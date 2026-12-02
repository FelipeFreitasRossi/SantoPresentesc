from fastapi import APIRouter, Depends, HTTPException, status
from pymongo.asynchronous.database import AsyncDatabase
from pymongo.errors import DuplicateKeyError

from app.api.deps import current_user, db_dep, optional_user
from app.core.utils import now, oid, serialize
from app.schemas import OrderIn, QuoteIn
from app.services import loyalty, orders, pricing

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
async def check_coupon(code: str, subtotal_cents: int, db: AsyncDatabase = Depends(db_dep)):
    c = await pricing.validate_coupon(db, code, subtotal_cents)
    return {"code": c["code"], "percent_off": c["percent_off"],
            "discount_cents": subtotal_cents * c["percent_off"] // 100}


# ---------- Checkout ----------
@router.post("/checkout/quote")
async def quote(data: QuoteIn, user: dict | None = Depends(optional_user), db: AsyncDatabase = Depends(db_dep)):
    q = await pricing.build_quote(db, data.items, data.shipping_method, data.coupon_code, data.redeem_points, user)
    q.pop("_coupon_id", None)
    return serialize(q)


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
