from fastapi import APIRouter, Depends, HTTPException, status
from pymongo.asynchronous.database import AsyncDatabase
from pymongo.errors import DuplicateKeyError

from app.api.deps import current_user, db_dep, optional_user
from app.core.config import settings
from app.core.utils import now, oid, serialize
from app.schemas import CardPayIn, OrderIn, QuoteIn, ShippingOptionsIn
from app.services import loyalty, orders, payments, pricing, shipping

router = APIRouter(tags=["conta"])


# ---------- Favoritos ----------
@router.get("/favorites")
async def list_favorites(user: dict = Depends(current_user), db: AsyncDatabase = Depends(db_dep)):
    ids = [f["product_id"] async for f in db.favorites.find({"user_id": user["_id"]})]
    products = [p async for p in db.products.find({"_id": {"$in": ids}, "active": True})]
    return {"product_ids": [str(i) for i in ids], "products": serialize(products)}


@router.put("/favorites/{product_id}", status_code=204)
async def add_favorite(product_id: str, user: dict = Depends(current_user), db: AsyncDatabase = Depends(db_dep)):
    pid = oid(product_id, "produto")
    if not await db.products.count_documents({"_id": pid}, limit=1):
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Produto não encontrado")
    try:
        await db.favorites.insert_one({"user_id": user["_id"], "product_id": pid, "created_at": now()})
    except DuplicateKeyError:
        pass  # idempotente


@router.delete("/favorites/{product_id}", status_code=204)
async def remove_favorite(product_id: str, user: dict = Depends(current_user), db: AsyncDatabase = Depends(db_dep)):
    await db.favorites.delete_one({"user_id": user["_id"], "product_id": oid(product_id, "produto")})


# ---------- Fidelidade ----------
@router.get("/loyalty")
async def my_loyalty(user: dict = Depends(current_user), db: AsyncDatabase = Depends(db_dep)):
    history = [t async for t in db.loyalty_transactions.find({"user_id": user["_id"]})
               .sort("created_at", -1).limit(30)]
    return {**loyalty.loyalty_summary(user), "history": serialize(history)}


# ---------- Cupom ----------
@router.get("/coupons/{code}")
async def check_coupon(code: str, subtotal_cents: int, user: dict | None = Depends(optional_user),
                       db: AsyncDatabase = Depends(db_dep)):
    c = await pricing.validate_coupon(db, code, subtotal_cents, user)
    return {"code": c["code"], "percent_off": c["percent_off"],
            "discount_cents": subtotal_cents * c["percent_off"] // 100}


# ---------- Checkout ----------
@router.post("/checkout/quote")
async def quote(data: QuoteIn, user: dict | None = Depends(optional_user), db: AsyncDatabase = Depends(db_dep)):
    q = await pricing.build_quote(db, data.items, data.cep, data.shipping_service, data.coupon_code, user)
    q.pop("_coupon_id", None)
    return serialize(q)


@router.post("/shipping/options")
async def shipping_options(data: ShippingOptionsIn, db: AsyncDatabase = Depends(db_dep)):
    lines, subtotal = await pricing.build_lines(db, data.items)
    return {"options": await shipping.options_for(data.cep, lines, subtotal),
            "free_shipping_from_cents": settings.shipping_free_from_cents}


@router.post("/orders", status_code=201)
async def create_order(data: OrderIn, user: dict = Depends(current_user), db: AsyncDatabase = Depends(db_dep)):
    order = await orders.create_order(db, data, user)
    return serialize(orders.public_order(order))


@router.get("/orders")
async def my_orders(user: dict = Depends(current_user), db: AsyncDatabase = Depends(db_dep)):
    docs = [o async for o in db.orders.find({"user_id": user["_id"]}).sort("created_at", -1).limit(50)]
    return serialize([orders.public_order(o) for o in docs])


@router.get("/orders/{order_id}")
async def my_order(order_id: str, user: dict = Depends(current_user), db: AsyncDatabase = Depends(db_dep)):
    o = await db.orders.find_one({"_id": oid(order_id, "pedido"), "user_id": user["_id"]})
    if not o:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Pedido não encontrado")
    return serialize(orders.public_order(o))


@router.post("/orders/{order_id}/cancel")
async def cancel(order_id: str, user: dict = Depends(current_user), db: AsyncDatabase = Depends(db_dep)):
    o = await orders.cancel_order(db, oid(order_id, "pedido"), user["_id"])
    return serialize(orders.public_order(o))


# ---------- Pagamento ----------
async def _my_order(db: AsyncDatabase, order_id: str, user: dict) -> dict:
    o = await db.orders.find_one({"_id": oid(order_id, "pedido"), "user_id": user["_id"]})
    if not o:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Pedido não encontrado")
    return o


@router.post("/orders/{order_id}/pay/pix")
async def pay_pix(order_id: str, user: dict = Depends(current_user), db: AsyncDatabase = Depends(db_dep)):
    """Gera o Pix do pedido: QR Code e código "copia e cola" para pagar sem sair do app."""
    order = await _my_order(db, order_id, user)
    result = await payments.pay_pix(db, order, user)
    return serialize(result)


@router.get("/orders/{order_id}/installments")
async def card_installments(order_id: str, bin: str, user: dict = Depends(current_user),
                            db: AsyncDatabase = Depends(db_dep)):
    """Bandeira e opções de parcelamento para os primeiros dígitos do cartão."""
    order = await _my_order(db, order_id, user)
    return await payments.installments(bin, order["total_cents"])


@router.post("/orders/{order_id}/pay/card")
async def pay_card(order_id: str, data: CardPayIn, user: dict = Depends(current_user),
                   db: AsyncDatabase = Depends(db_dep)):
    """Paga com cartão de crédito usando o token gerado no app (o número do cartão nunca passa por aqui)."""
    order = await _my_order(db, order_id, user)
    result = await payments.pay_card(db, order, user, data)
    order = await db.orders.find_one({"_id": order["_id"]})
    return {**result, "order": serialize(orders.public_order(order))}


@router.post("/orders/{order_id}/payment/refresh")
async def refresh_payment(order_id: str, user: dict = Depends(current_user), db: AsyncDatabase = Depends(db_dep)):
    """Confere no Mercado Pago se o pedido já foi pago (usado quando o cliente volta do pagamento)."""
    order = await _my_order(db, order_id, user)
    await payments.sync_order(db, order)
    order = await db.orders.find_one({"_id": order["_id"]})
    return serialize(orders.public_order(order))
