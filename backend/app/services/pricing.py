"""Cálculo de preços. O servidor é a única fonte de verdade: o frontend só exibe."""
from bson import ObjectId
from bson.errors import InvalidId
from fastapi import HTTPException, status
from pymongo.asynchronous.database import AsyncDatabase

from app.core.config import settings
from app.core.utils import now
from app.services import loyalty


def unit_price(product: dict) -> int:
    promo = product.get("promo_price_cents")
    return promo if promo and promo < product["price_cents"] else product["price_cents"]


def shipping_cost(method: str, subtotal_cents: int) -> int:
    if method == "express":
        return settings.shipping_express_cents
    return 0 if subtotal_cents >= settings.shipping_free_from_cents else settings.shipping_standard_cents


async def validate_coupon(db: AsyncDatabase, code: str, subtotal_cents: int) -> dict:
    coupon = await db.coupons.find_one({"code": code.strip().upper(), "active": True})
    if not coupon:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Cupom inválido")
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


async def build_quote(db: AsyncDatabase, items: list, shipping_method: str, coupon_code: str | None,
                      redeem_points: int, user: dict | None) -> dict:
    ids = []
    for it in items:
        try:
            ids.append(ObjectId(it.product_id))
        except (InvalidId, TypeError):
            raise HTTPException(status.HTTP_400_BAD_REQUEST, "Produto inválido no carrinho")

    products = {p["_id"]: p async for p in db.products.find({"_id": {"$in": ids}, "active": True})}

    lines, subtotal = [], 0
    for it in items:
        p = products.get(ObjectId(it.product_id))
        if not p:
            raise HTTPException(status.HTTP_400_BAD_REQUEST, "Um dos produtos não está mais disponível")
        if p.get("variants") and it.variant not in p["variants"]:
            raise HTTPException(status.HTTP_400_BAD_REQUEST, f"Escolha uma opção válida para {p['name']}")
        if p["stock"] < it.quantity:
            raise HTTPException(status.HTTP_409_CONFLICT,
                                f"Estoque insuficiente para {p['name']} (disponível: {p['stock']})")
        price = unit_price(p)
        total = price * it.quantity
        subtotal += total
        lines.append({
            "product_id": p["_id"], "name": p["name"], "slug": p["slug"],
            "image": (p.get("images") or [None])[0], "variant": it.variant,
            "quantity": it.quantity, "unit_price_cents": price, "total_cents": total,
        })

    coupon_discount, coupon_doc = 0, None
    if coupon_code:
        coupon_doc = await validate_coupon(db, coupon_code, subtotal)
        coupon_discount = subtotal * coupon_doc["percent_off"] // 100

    after_coupon = subtotal - coupon_discount
    summary = loyalty.loyalty_summary(user) if user else None

    max_by_value = after_coupon * settings.loyalty_max_redeem_percent // 100 // settings.loyalty_point_value_cents
    max_redeem = min(summary["points"], max_by_value) if summary else 0
    if max_redeem < settings.loyalty_min_redeem:
        max_redeem = 0

    if redeem_points:
        if not user:
            raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Entre na sua conta para usar pontos")
        if redeem_points < settings.loyalty_min_redeem:
            raise HTTPException(status.HTTP_400_BAD_REQUEST,
                                f"O resgate mínimo é de {settings.loyalty_min_redeem} pontos")
        if redeem_points > max_redeem:
            raise HTTPException(status.HTTP_400_BAD_REQUEST,
                                f"Você pode usar no máximo {max_redeem} pontos neste pedido")
    points_discount = redeem_points * settings.loyalty_point_value_cents

    shipping = shipping_cost(shipping_method, subtotal)
    products_total = after_coupon - points_discount
    earn = loyalty.points_for_purchase(products_total)

    return {
        "lines": lines,
        "subtotal_cents": subtotal,
        "coupon": {"code": coupon_doc["code"], "percent_off": coupon_doc["percent_off"]} if coupon_doc else None,
        "coupon_discount_cents": coupon_discount,
        "redeem_points": redeem_points,
        "points_discount_cents": points_discount,
        "max_redeem_points": max_redeem,
        "shipping_method": shipping_method,
        "shipping_cents": shipping,
        "free_shipping_from_cents": settings.shipping_free_from_cents,
        "total_cents": products_total + shipping,
        "points_to_earn": earn,
        "_coupon_id": coupon_doc["_id"] if coupon_doc else None,
    }
