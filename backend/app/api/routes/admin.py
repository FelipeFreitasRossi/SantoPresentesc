from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException, status
from pymongo.asynchronous.database import AsyncDatabase
from pymongo.errors import DuplicateKeyError

from app.api.deps import admin_user, db_dep
from app.core.utils import now, oid, serialize
from app.schemas import CouponIn, OrderStatusIn, ProductIn, ProductPatch
from app.services import orders

router = APIRouter(prefix="/admin", tags=["admin"], dependencies=[Depends(admin_user)])


@router.get("/dashboard")
async def dashboard(db: AsyncDatabase = Depends(db_dep)):
    paid = {"payment_status": "aprovado"}
    agg = await (await db.orders.aggregate([
        {"$match": paid},
        {"$group": {"_id": None, "revenue": {"$sum": "$total_cents"}, "count": {"$sum": 1}}},
    ])).to_list(1)
    return {
        "revenue_cents": agg[0]["revenue"] if agg else 0,
        "paid_orders": agg[0]["count"] if agg else 0,
        "orders_total": await db.orders.count_documents({}),
        "pending_payment": await db.orders.count_documents({"payment_status": "pendente"}),
        "customers": await db.users.count_documents({"role": "customer"}),
        "low_stock": serialize([p async for p in db.products.find({"stock": {"$lte": 5}, "active": True},
                                                                  {"name": 1, "stock": 1})]),
        "top_products": serialize([p async for p in db.products.find({}, {"name": 1, "sold_count": 1})
                                  .sort("sold_count", -1).limit(5)]),
    }


@router.get("/orders")
async def all_orders(db: AsyncDatabase = Depends(db_dep), status_filter: str | None = None):
    q = {"status": status_filter} if status_filter else {}
    docs = [o async for o in db.orders.find(q).sort("created_at", -1).limit(100)]
    return serialize([orders.public_order(o) for o in docs])


@router.patch("/orders/{order_id}/status")
async def update_status(order_id: str, data: OrderStatusIn, db: AsyncDatabase = Depends(db_dep)):
    o = await orders.set_status(db, oid(order_id, "pedido"), data.status)
    return serialize(orders.public_order(o))


@router.post("/orders/{order_id}/cancel")
async def admin_cancel(order_id: str, db: AsyncDatabase = Depends(db_dep)):
    o = await orders.cancel_order(db, oid(order_id, "pedido"), None)
    return serialize(orders.public_order(o))


@router.post("/products", status_code=201)
async def create_product(data: ProductIn, db: AsyncDatabase = Depends(db_dep)):
    if not await db.categories.count_documents({"slug": data.category_slug}, limit=1):
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Categoria inexistente")
    doc = {**data.model_dump(), "sold_count": 0, "created_at": now()}
    try:
        res = await db.products.insert_one(doc)
    except DuplicateKeyError:
        raise HTTPException(status.HTTP_409_CONFLICT, "Já existe um produto com este slug")
    doc["_id"] = res.inserted_id
    return serialize(doc)


@router.patch("/products/{product_id}")
async def patch_product(product_id: str, data: ProductPatch, db: AsyncDatabase = Depends(db_dep)):
    changes = data.model_dump(exclude_unset=True)
    pid = oid(product_id, "produto")
    if changes:
        await db.products.update_one({"_id": pid}, {"$set": changes})
    p = await db.products.find_one({"_id": pid})
    if not p:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Produto não encontrado")
    return serialize(p)


@router.delete("/products/{product_id}", status_code=204)
async def deactivate_product(product_id: str, db: AsyncDatabase = Depends(db_dep)):
    # Exclusão lógica: pedidos antigos continuam referenciando o produto.
    await db.products.update_one({"_id": oid(product_id, "produto")}, {"$set": {"active": False}})


@router.post("/coupons", status_code=201)
async def create_coupon(data: CouponIn, db: AsyncDatabase = Depends(db_dep)):
    doc = data.model_dump()
    if doc["expires_at"]:
        try:
            doc["expires_at"] = datetime.fromisoformat(doc["expires_at"])
        except ValueError:
            raise HTTPException(status.HTTP_400_BAD_REQUEST, "Data de validade inválida")
    doc.update({"uses": 0, "created_at": now()})
    try:
        res = await db.coupons.insert_one(doc)
    except DuplicateKeyError:
        raise HTTPException(status.HTTP_409_CONFLICT, "Cupom já existe")
    doc["_id"] = res.inserted_id
    return serialize(doc)
