"""Regras de pedidos: reserva de estoque, pontos, cupom, aprovação e cancelamento.

Sem transações multi-documento: cada reserva é um update condicional atômico e,
se algo falhar no meio, as reservas já feitas são desfeitas (compensação).
Assim funciona tanto no Atlas quanto num MongoDB local standalone.
"""
import logging
from datetime import timedelta

from bson import ObjectId
from fastapi import HTTPException, status
from pymongo import ReturnDocument
from pymongo.asynchronous.database import AsyncDatabase
from pymongo.errors import DuplicateKeyError

from app.core.config import settings
from app.core.utils import now
from app.schemas import OrderIn
from app.services import loyalty, pricing, realtime, stock

log = logging.getLogger("santo.orders")

STATUS_FLOW = ["pedido_recebido", "pagamento_aprovado", "preparando", "enviado", "saiu_para_entrega", "entregue"]
STATUS_LABEL = {
    "pedido_recebido": "Pedido recebido",
    "pagamento_aprovado": "Pagamento aprovado",
    "preparando": "Preparando pedido",
    "enviado": "Pedido enviado",
    "saiu_para_entrega": "Saiu para entrega",
    "entregue": "Pedido entregue",
    "cancelado": "Pedido cancelado",
}


async def _next_number(db: AsyncDatabase) -> str:
    doc = await db.counters.find_one_and_update(
        {"_id": "orders"}, {"$inc": {"seq": 1}}, upsert=True, return_document=ReturnDocument.AFTER)
    return f"SP-{doc['seq']:06d}"


async def _release_stock(db: AsyncDatabase, lines: list) -> None:
    for line in lines:
        await stock.release(db, line["product_id"], line.get("variant"), line["quantity"])


async def _release_coupon(db: AsyncDatabase, order_id: ObjectId, coupon_id) -> None:
    if coupon_id:
        await db.coupons.update_one({"_id": coupon_id}, {"$inc": {"uses": -1}})
        await db.coupon_uses.delete_many({"order_id": order_id})


async def create_order(db: AsyncDatabase, data: OrderIn, user: dict) -> dict:
    if not user.get("cpf"):
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Cadastre seu CPF para finalizar a compra")
    quote = await pricing.build_quote(db, data.items, data.address.cep, data.shipping_service,
                                      data.coupon_code, user)
    if quote["shipping"] is None:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Escolha a forma de entrega")
    order_id = ObjectId()
    reserved: list = []
    points_reserved = False
    coupon_reserved = False
    try:
        for line in quote["lines"]:
            if not await stock.reserve(db, line["product_id"], line.get("variant"), line["quantity"]):
                size = f" (tamanho {line['variant']})" if line.get("variant") else ""
                raise HTTPException(status.HTTP_409_CONFLICT, f"{line['name']}{size} acabou de esgotar")
            reserved.append(line)

        if quote["redeem_points"]:
            names = ", ".join(line["name"] for line in quote["lines"] if line["reward"])
            if not await loyalty.reserve_redeem(db, user["_id"], quote["redeem_points"], order_id, f"Resgate: {names}"[:120]):
                raise HTTPException(status.HTTP_409_CONFLICT, "Saldo de pontos insuficiente")
            points_reserved = True

        if quote["_coupon_id"]:
            res = await db.coupons.update_one(
                {"_id": quote["_coupon_id"],
                 "$or": [{"max_uses": None}, {"$expr": {"$lt": ["$uses", "$max_uses"]}}]},
                {"$inc": {"uses": 1}})
            if res.modified_count != 1:
                raise HTTPException(status.HTTP_409_CONFLICT, "Cupom esgotado")
            coupon_reserved = True
            try:
                # Trava "uma vez por pessoa" à prova de dois pedidos simultâneos (índices únicos)
                await db.coupon_uses.insert_one({"coupon_id": quote["_coupon_id"], "user_id": user["_id"],
                                                 "cpf": user.get("cpf"), "order_id": order_id, "created_at": now()})
            except DuplicateKeyError:
                raise HTTPException(status.HTTP_409_CONFLICT, "Você já usou este cupom. Cada cupom vale uma vez por pessoa.")

        ts = now()
        order = {
            "_id": order_id,
            "number": await _next_number(db),
            "user_id": user["_id"],
            "items": quote["lines"],
            "address": data.address.model_dump(),
            "shipping": quote["shipping"],
            "payment_method": data.payment_method,
            "gift_message": (data.gift_message or "").strip() or None,
            "subtotal_cents": quote["subtotal_cents"],
            "coupon": quote["coupon"],
            "coupon_id": quote["_coupon_id"],
            "coupon_discount_cents": quote["coupon_discount_cents"],
            "redeem_points": quote["redeem_points"],
            "shipping_cents": quote["shipping_cents"],
            "total_cents": quote["total_cents"],
            "points_to_earn": quote["points_to_earn"],
            "points_credited": False,
            "status": "pedido_recebido",
            "payment_status": "pendente",
            "timeline": [{"status": "pedido_recebido", "at": ts}],
            "created_at": ts,
            "updated_at": ts,
        }
        await db.orders.insert_one(order)
    except Exception:
        await _release_stock(db, reserved)
        if points_reserved:
            await loyalty.refund_redeem(db, user["_id"], quote["redeem_points"], order_id)
        if coupon_reserved:
            await _release_coupon(db, order_id, quote["_coupon_id"])
        raise

    realtime.order_changed(db, order_id, "created")  # sininho no painel
    if order["total_cents"] == 0:
        # Nada a pagar em dinheiro (ex.: resgate com frete grátis): o pedido já segue para preparação
        return await approve_payment(db, order_id, "pontos")
    return order


async def approve_payment(db: AsyncDatabase, order_id: ObjectId, source: str, payment_info: dict | None = None) -> dict:
    """Chamado pelo webhook validado do gateway (ou manualmente pelo admin).
    Idempotente: só age uma vez por pedido."""
    ts = now()
    order = await db.orders.find_one_and_update(
        {"_id": order_id, "payment_status": "pendente", "status": {"$ne": "cancelado"}},
        {"$set": {"payment_status": "aprovado", "status": "pagamento_aprovado", "updated_at": ts,
                  "payment_source": source, "payment_info": payment_info},
         "$push": {"timeline": {"status": "pagamento_aprovado", "at": ts}}},
        return_document=ReturnDocument.AFTER)
    if not order:
        raise HTTPException(status.HTTP_409_CONFLICT, "Pedido não está aguardando pagamento")

    for line in order["items"]:
        await db.products.update_one({"_id": line["product_id"]}, {"$inc": {"sold_count": line["quantity"]}})

    user = await db.users.find_one({"_id": order["user_id"]})
    if user:
        products_paid = order["total_cents"] - order["shipping_cents"]
        pts = loyalty.points_for_purchase(products_paid)
        res = await db.orders.update_one({"_id": order_id, "points_credited": False},
                                         {"$set": {"points_credited": True, "points_earned": pts}})
        if res.modified_count == 1:
            await loyalty.grant(db, user["_id"], pts, "earn", f"Compra {order['number']}", order_id)
    realtime.order_changed(db, order_id, "paid")
    return await db.orders.find_one({"_id": order_id})


async def set_status(db: AsyncDatabase, order_id: ObjectId, new_status: str, tracking_code: str | None = None) -> dict:
    order = await db.orders.find_one({"_id": order_id})
    if not order:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Pedido não encontrado")
    if order["status"] == "cancelado":
        raise HTTPException(status.HTTP_409_CONFLICT, "Pedido cancelado")
    if new_status == "pagamento_aprovado":
        return await approve_payment(db, order_id, "admin")
    if order["payment_status"] != "aprovado":
        raise HTTPException(status.HTTP_409_CONFLICT, "Aprove o pagamento antes de avançar o pedido")
    if STATUS_FLOW.index(new_status) <= STATUS_FLOW.index(order["status"]):
        raise HTTPException(status.HTTP_409_CONFLICT, "O status só pode avançar")
    ts = now()
    changes: dict = {"status": new_status, "updated_at": ts}
    if tracking_code:
        changes["tracking_code"] = tracking_code.strip()
    await db.orders.update_one({"_id": order_id},
                               {"$set": changes, "$push": {"timeline": {"status": new_status, "at": ts}}})
    realtime.order_changed(db, order_id, "status")
    return await db.orders.find_one({"_id": order_id})


async def cancel_order(db: AsyncDatabase, order_id: ObjectId, user_id: ObjectId | None) -> dict:
    """Cliente pode cancelar enquanto o pagamento estiver pendente."""
    query = {"_id": order_id, "payment_status": "pendente", "status": "pedido_recebido"}
    if user_id is not None:
        query["user_id"] = user_id
    ts = now()
    order = await db.orders.find_one_and_update(
        query,
        {"$set": {"status": "cancelado", "payment_status": "cancelado", "updated_at": ts},
         "$push": {"timeline": {"status": "cancelado", "at": ts}}},
        return_document=ReturnDocument.AFTER)
    if not order:
        raise HTTPException(status.HTTP_409_CONFLICT, "Este pedido não pode mais ser cancelado")
    await _release_stock(db, order["items"])
    await loyalty.refund_redeem(db, order["user_id"], order.get("redeem_points", 0), order_id)  # devolve pontos de resgates
    await _release_coupon(db, order_id, order.get("coupon_id"))  # cancelado: a pessoa pode usar o cupom de novo
    realtime.order_changed(db, order_id, "cancelled")
    return order


async def expire_unpaid(db: AsyncDatabase) -> int:
    """Cancela pedidos sem pagamento depois do prazo e devolve estoque, pontos e cupom.
    Antes de cancelar, confere no Mercado Pago se o pagamento não foi feito."""
    from app.services import payments  # import tardio evita ciclo

    limit = now() - timedelta(hours=settings.order_payment_timeout_hours)
    cancelled = 0
    async for order in db.orders.find({"payment_status": "pendente", "status": "pedido_recebido", "created_at": {"$lt": limit}}):
        try:
            if await payments.sync_order(db, order):
                continue  # estava pago: foi aprovado agora
            await cancel_order(db, order["_id"], None)
            cancelled += 1
        except HTTPException:
            pass
        except Exception:
            log.exception("Falha ao expirar pedido %s", order.get("number"))
    if cancelled:
        log.info("%s pedido(s) não pagos cancelados automaticamente", cancelled)
    return cancelled


def public_order(order: dict) -> dict:
    o = {k: v for k, v in order.items() if k not in ("coupon_id", "mp_preference_id", "mp_orders", "card_attempts", "pix_attempts", "last_card_status")}
    if o.get("pix") and order.get("payment_status") != "pendente":
        o["pix"] = None  # QR Code só interessa enquanto o pedido espera pagamento
    o["status_label"] = STATUS_LABEL.get(order["status"], order["status"])
    return o
