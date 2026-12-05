"""Cálculo de preços. O servidor é a única fonte de verdade: o frontend só exibe."""
from bson import ObjectId
from bson.errors import InvalidId
from fastapi import HTTPException, status
from pymongo.asynchronous.database import AsyncDatabase

from app.core.config import settings
from app.core.utils import now
from app.services import loyalty, shipping, stock


def unit_price(product: dict) -> int:
    promo = product.get("promo_price_cents")
    return promo if promo and promo < product["price_cents"] else product["price_cents"]


async def validate_coupon(db: AsyncDatabase, code: str, subtotal_cents: int, user: dict | None = None) -> dict:
    coupon = await db.coupons.find_one({"code": code.strip().upper(), "active": True})
    if not coupon:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Cupom inválido")
    if not user:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Entre na sua conta para usar cupons")
    # Cada cupom vale uma vez por pessoa: por conta e por CPF (pedidos cancelados liberam o uso)
    who = [{"user_id": user["_id"]}] + ([{"cpf": user["cpf"]}] if user.get("cpf") else [])
    if await db.coupon_uses.find_one({"coupon_id": coupon["_id"], "$or": who}, {"_id": 1}):
        raise HTTPException(status.HTTP_400_BAD_REQUEST, f"Você já usou o cupom {coupon['code']}. Cada cupom vale uma vez por pessoa.")
    exp = coupon.get("expires_at")
    if exp and exp < now():
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Cupom expirado")
    if coupon.get("max_uses") is not None and coupon.get("uses", 0) >= coupon["max_uses"]:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Cupom esgotado")
    if subtotal_cents < coupon.get("min_subtotal_cents", 0):
        minimo = coupon["min_subtotal_cents"] / 100
        raise HTTPException(status.HTTP_400_BAD_REQUEST,
                            f"Cupom válido para compras a partir de R$ {minimo:.2f}".replace(".", ","))
    return coupon


async def build_lines(db: AsyncDatabase, items: list) -> tuple[list[dict], int]:
    """Valida produtos, tamanhos e estoque; devolve as linhas com preço oficial."""
    ids = []
    for it in items:
        try:
            ids.append(ObjectId(it.product_id))
        except (InvalidId, TypeError):
            raise HTTPException(status.HTTP_400_BAD_REQUEST, "Produto inválido na sacola")

    products = {p["_id"]: p async for p in db.products.find({"_id": {"$in": ids}, "active": True})}

    lines, subtotal = [], 0
    wanted: dict[tuple, int] = {}
    for it in items:
        p = products.get(ObjectId(it.product_id))
        if not p:
            raise HTTPException(status.HTTP_400_BAD_REQUEST, "Uma das peças não está mais disponível")
        sizes = [s["size"] for s in (p.get("sizes") or [])]
        if sizes and it.variant not in sizes:
            raise HTTPException(status.HTTP_400_BAD_REQUEST, f"Escolha um tamanho válido para {p['name']}")
        size = it.variant if sizes else None
        key = (p["_id"], size)
        wanted[key] = wanted.get(key, 0) + it.quantity
        disp = stock.available(p, size)
        if disp < wanted[key]:
            label = f" tamanho {size}" if size else ""
            raise HTTPException(status.HTTP_409_CONFLICT,
                                f"Estoque insuficiente para {p['name']}{label} (disponível: {disp})")
        if it.reward:
            # Resgate com pontos: a peça sai por R$ 0 e custa `points_price` pontos por unidade
            if not p.get("points_price"):
                raise HTTPException(status.HTTP_400_BAD_REQUEST, f"{p['name']} não está disponível para resgate com pontos")
            price, points_cost = 0, int(p["points_price"]) * it.quantity
        else:
            price, points_cost = unit_price(p), 0
        total = price * it.quantity
        subtotal += total
        lines.append({
            "product_id": p["_id"], "name": p["name"], "slug": p["slug"],
            "image": (p.get("images") or [None])[0], "variant": size,
            "quantity": it.quantity, "unit_price_cents": price, "total_cents": total,
            "weight_g": int(p.get("weight_g", 300)),
            "reward": bool(it.reward), "points_cost": points_cost,
            # valor de referência da peça (para frete/seguro), não cobrado em resgates
            "reference_price_cents": unit_price(p),
        })
    return lines, subtotal


async def build_quote(db: AsyncDatabase, items: list, cep: str | None, shipping_service: str | None,
                      coupon_code: str | None, user: dict | None) -> dict:
    lines, subtotal = await build_lines(db, items)

    # subtotal = só peças pagas em dinheiro (resgates valem R$ 0)
    coupon_discount, coupon_doc = 0, None
    if coupon_code:
        coupon_doc = await validate_coupon(db, coupon_code, subtotal, user)
        coupon_discount = subtotal * coupon_doc["percent_off"] // 100

    reward_points = sum(line["points_cost"] for line in lines)
    balance = loyalty.loyalty_summary(user)["points"] if user else 0
    if reward_points:
        if not user:
            raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Entre na sua conta para resgatar peças com pontos")
        if reward_points > balance:
            raise HTTPException(status.HTTP_400_BAD_REQUEST,
                                f"Pontos insuficientes: o resgate precisa de {reward_points} pontos e você tem {balance}")

    ship = None
    if cep and shipping_service:
        ship = await shipping.resolve(cep, shipping_service, lines, subtotal)
    shipping_cents = ship["price_cents"] if ship else 0
    products_total = subtotal - coupon_discount

    return {
        "lines": lines,
        "subtotal_cents": subtotal,
        "coupon": {"code": coupon_doc["code"], "percent_off": coupon_doc["percent_off"]} if coupon_doc else None,
        "coupon_discount_cents": coupon_discount,
        "reward_points": reward_points,
        "redeem_points": reward_points,  # nome usado nos pedidos (estorno ao cancelar)
        "points_balance": balance,
        "shipping": ship,
        "shipping_pending": ship is None,
        "shipping_cents": shipping_cents,
        "free_shipping_from_cents": settings.shipping_free_from_cents,
        "total_cents": products_total + shipping_cents,
        "points_to_earn": loyalty.points_for_purchase(products_total),
        "_coupon_id": coupon_doc["_id"] if coupon_doc else None,
    }
