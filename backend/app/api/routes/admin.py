"""Painel administrativo (somente usuários com role "admin")."""
import re
from datetime import datetime, timedelta

from bson import Binary
from fastapi import APIRouter, Depends, File, HTTPException, UploadFile, status
from pymongo.asynchronous.database import AsyncDatabase
from pymongo.errors import DuplicateKeyError

from app.api.deps import admin_user, db_dep
from app.core.config import settings
from app.core.utils import now, oid, serialize
from app.schemas import CategoryIn, CategoryPatch, CouponIn, CouponPatch, OrderStatusIn, PointsAdjustIn, ProductIn, ProductPatch
from app.services import loyalty, orders, payments, stock

router = APIRouter(prefix="/admin", tags=["admin"], dependencies=[Depends(admin_user)])

ALLOWED_IMAGES = {"image/jpeg": "jpg", "image/png": "png", "image/webp": "webp"}


# ---------- Dashboard ----------
@router.get("/dashboard")
async def dashboard(db: AsyncDatabase = Depends(db_dep)):
    paid = {"payment_status": "aprovado"}
    agg = await (await db.orders.aggregate([
        {"$match": paid},
        {"$group": {"_id": None, "revenue": {"$sum": "$total_cents"}, "count": {"$sum": 1}}},
    ])).to_list(1)

    since = (now() - timedelta(days=29)).replace(hour=0, minute=0, second=0, microsecond=0)
    daily = await (await db.orders.aggregate([
        {"$match": {**paid, "created_at": {"$gte": since}}},
        {"$group": {"_id": {"$dateToString": {"format": "%Y-%m-%d", "date": "$created_at", "timezone": "America/Sao_Paulo"}},
                    "revenue": {"$sum": "$total_cents"}, "orders": {"$sum": 1}}},
        {"$sort": {"_id": 1}},
    ])).to_list(40)
    by_day = {d["_id"]: d for d in daily}
    series = []
    for i in range(30):
        day = (since + timedelta(days=i)).strftime("%Y-%m-%d")
        d = by_day.get(day, {})
        series.append({"date": day, "revenue_cents": d.get("revenue", 0), "orders": d.get("orders", 0)})

    low = []
    async for p in db.products.find({"active": True}, {"name": 1, "stock": 1, "sizes": 1}):
        sizes = p.get("sizes") or []
        low_sizes = [s for s in sizes if s["stock"] <= 3]
        if (sizes and low_sizes) or (not sizes and p.get("stock", 0) <= 5):
            low.append({"id": str(p["_id"]), "name": p["name"], "stock": p.get("stock", 0),
                        "sizes": [{"size": s["size"], "stock": s["stock"]} for s in low_sizes]})

    club = await (await db.orders.aggregate([
        {"$match": {**paid, "redeem_points": {"$gt": 0}}},
        {"$group": {"_id": None, "points": {"$sum": "$redeem_points"}, "orders": {"$sum": 1}}},
    ])).to_list(1)
    balance = await (await db.users.aggregate([
        {"$group": {"_id": None, "points": {"$sum": "$loyalty.points"}}},
    ])).to_list(1)

    return {
        "club": {
            "redeemed_points": club[0]["points"] if club else 0,
            "reward_orders": club[0]["orders"] if club else 0,
            "outstanding_points": balance[0]["points"] if balance else 0,
            "reward_products": await db.products.count_documents({"active": True, "points_price": {"$gt": 0}}),
        },
        "revenue_cents": agg[0]["revenue"] if agg else 0,
        "paid_orders": agg[0]["count"] if agg else 0,
        "orders_total": await db.orders.count_documents({}),
        "pending_payment": await db.orders.count_documents({"payment_status": "pendente", "status": {"$ne": "cancelado"}}),
        "to_ship": await db.orders.count_documents({"status": {"$in": ["pagamento_aprovado", "preparando"]}}),
        "late_payments": await db.orders.count_documents({"payment_status": "pago_apos_cancelamento"}),
        "customers": await db.users.count_documents({"role": "customer"}),
        "sales_last_30_days": series,
        "low_stock": low,
        "top_products": serialize([p async for p in db.products.find({}, {"name": 1, "sold_count": 1, "images": 1})
                                  .sort("sold_count", -1).limit(5)]),
    }


# ---------- Imagens ----------
@router.post("/images", status_code=201)
async def upload_image(file: UploadFile = File(...), db: AsyncDatabase = Depends(db_dep)):
    if file.content_type not in ALLOWED_IMAGES:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Envie uma imagem JPG, PNG ou WEBP")
    data = await file.read(settings.max_image_mb * 1024 * 1024 + 1)
    if len(data) > settings.max_image_mb * 1024 * 1024:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, f"A imagem pode ter no máximo {settings.max_image_mb} MB")
    res = await db.images.insert_one({"content_type": file.content_type, "data": Binary(data),
                                      "size": len(data), "created_at": now()})
    return {"id": str(res.inserted_id), "url": f"/api/images/{res.inserted_id}"}


# ---------- Produtos ----------
def _normalize_stock(doc: dict) -> dict:
    if "sizes" in doc and doc["sizes"] is not None:
        doc["sizes"] = [{"size": s["size"].strip().upper(), "stock": int(s["stock"])} for s in doc["sizes"]]
        if doc["sizes"]:
            doc["stock"] = stock.total_stock(doc["sizes"])
    return doc


@router.get("/products")
async def list_products(db: AsyncDatabase = Depends(db_dep), q: str | None = None):
    query: dict = {}
    if q:
        query["name"] = re.compile(re.escape(q), re.IGNORECASE)
    docs = [p async for p in db.products.find(query).sort([("active", -1), ("created_at", -1)]).limit(300)]
    return serialize(docs)


@router.get("/products/{product_id}")
async def get_product(product_id: str, db: AsyncDatabase = Depends(db_dep)):
    p = await db.products.find_one({"_id": oid(product_id, "produto")})
    if not p:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Produto não encontrado")
    return serialize(p)


@router.post("/products", status_code=201)
async def create_product(data: ProductIn, db: AsyncDatabase = Depends(db_dep)):
    if not await db.categories.count_documents({"slug": data.category_slug}, limit=1):
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Categoria inexistente")
    doc = _normalize_stock({**data.model_dump(), "sold_count": 0, "created_at": now()})
    try:
        res = await db.products.insert_one(doc)
    except DuplicateKeyError:
        raise HTTPException(status.HTTP_409_CONFLICT, "Já existe um produto com este endereço (slug)")
    doc["_id"] = res.inserted_id
    return serialize(doc)


@router.patch("/products/{product_id}")
async def patch_product(product_id: str, data: ProductPatch, db: AsyncDatabase = Depends(db_dep)):
    changes = _normalize_stock(data.model_dump(exclude_unset=True))
    pid = oid(product_id, "produto")
    if "category_slug" in changes and not await db.categories.count_documents({"slug": changes["category_slug"]}, limit=1):
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Categoria inexistente")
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


# ---------- Categorias ----------
@router.get("/categories")
async def list_categories(db: AsyncDatabase = Depends(db_dep)):
    return serialize([c async for c in db.categories.find({}).sort("order", 1)])


@router.post("/categories", status_code=201)
async def create_category(data: CategoryIn, db: AsyncDatabase = Depends(db_dep)):
    doc = data.model_dump()
    try:
        res = await db.categories.insert_one(doc)
    except DuplicateKeyError:
        raise HTTPException(status.HTTP_409_CONFLICT, "Categoria já existe")
    doc["_id"] = res.inserted_id
    return serialize(doc)


@router.patch("/categories/{slug}")
async def patch_category(slug: str, data: CategoryPatch, db: AsyncDatabase = Depends(db_dep)):
    changes = data.model_dump(exclude_unset=True)
    if changes:
        await db.categories.update_one({"slug": slug}, {"$set": changes})
    c = await db.categories.find_one({"slug": slug})
    if not c:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Categoria não encontrada")
    return serialize(c)


# ---------- Cupons ----------
def _parse_date(value: str | None) -> datetime | None:
    if not value:
        return None
    try:
        d = datetime.fromisoformat(value)
    except ValueError:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Data de validade inválida (use AAAA-MM-DD)")
    if d.tzinfo is None:
        d = d.replace(hour=23, minute=59, second=59).astimezone()
    return d


@router.get("/coupons")
async def list_coupons(db: AsyncDatabase = Depends(db_dep)):
    return serialize([c async for c in db.coupons.find({}).sort("created_at", -1)])


@router.post("/coupons", status_code=201)
async def create_coupon(data: CouponIn, db: AsyncDatabase = Depends(db_dep)):
    doc = data.model_dump()
    doc["expires_at"] = _parse_date(doc["expires_at"])
    doc.update({"uses": 0, "created_at": now()})
    try:
        res = await db.coupons.insert_one(doc)
    except DuplicateKeyError:
        raise HTTPException(status.HTTP_409_CONFLICT, "Cupom já existe")
    doc["_id"] = res.inserted_id
    return serialize(doc)


@router.patch("/coupons/{code}")
async def patch_coupon(code: str, data: CouponPatch, db: AsyncDatabase = Depends(db_dep)):
    changes = data.model_dump(exclude_unset=True)
    if "expires_at" in changes:
        changes["expires_at"] = _parse_date(changes["expires_at"])
    if changes:
        await db.coupons.update_one({"code": code.upper()}, {"$set": changes})
    c = await db.coupons.find_one({"code": code.upper()})
    if not c:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Cupom não encontrado")
    return serialize(c)


# ---------- Pedidos ----------
@router.get("/orders")
async def all_orders(db: AsyncDatabase = Depends(db_dep), status_filter: str | None = None, q: str | None = None):
    query: dict = {}
    if status_filter == "aguardando_pagamento":
        query = {"payment_status": "pendente", "status": {"$ne": "cancelado"}}
    elif status_filter == "pago_apos_cancelamento":
        query = {"payment_status": "pago_apos_cancelamento"}
    elif status_filter:
        query["status"] = status_filter
    if q:
        query["number"] = re.compile(re.escape(q.strip().upper()))
    docs = [o async for o in db.orders.find(query).sort("created_at", -1).limit(200)]
    user_ids = list({o["user_id"] for o in docs})
    names = {u["_id"]: u["name"] async for u in db.users.find({"_id": {"$in": user_ids}}, {"name": 1})}
    out = []
    for o in docs:
        po = orders.public_order(o)
        po["customer_name"] = names.get(o["user_id"], "")
        out.append(po)
    return serialize(out)


@router.get("/orders/{order_id}")
async def order_detail(order_id: str, db: AsyncDatabase = Depends(db_dep)):
    o = await db.orders.find_one({"_id": oid(order_id, "pedido")})
    if not o:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Pedido não encontrado")
    u = await db.users.find_one({"_id": o["user_id"]}, {"name": 1, "email": 1, "phone": 1, "created_at": 1, "cpf": 1, "cpf_verified_by": 1})
    out = orders.public_order(o)
    out["customer"] = u
    out["customer_orders"] = await db.orders.count_documents({"user_id": o["user_id"]})
    return serialize(out)


@router.patch("/orders/{order_id}/status")
async def update_status(order_id: str, data: OrderStatusIn, db: AsyncDatabase = Depends(db_dep)):
    o = await orders.set_status(db, oid(order_id, "pedido"), data.status, data.tracking_code)
    return serialize(orders.public_order(o))


@router.post("/orders/{order_id}/payment/refresh")
async def admin_refresh_payment(order_id: str, db: AsyncDatabase = Depends(db_dep)):
    o = await db.orders.find_one({"_id": oid(order_id, "pedido")})
    if not o:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Pedido não encontrado")
    await payments.sync_order(db, o)
    return serialize(orders.public_order(await db.orders.find_one({"_id": o["_id"]})))


@router.post("/orders/{order_id}/cancel")
async def admin_cancel(order_id: str, db: AsyncDatabase = Depends(db_dep)):
    o = await orders.cancel_order(db, oid(order_id, "pedido"), None)
    return serialize(orders.public_order(o))


# ---------- Clientes ----------
@router.get("/customers")
async def customers(db: AsyncDatabase = Depends(db_dep), q: str | None = None):
    query: dict = {"role": "customer"}
    if q:
        rx = re.compile(re.escape(q), re.IGNORECASE)
        query["$or"] = [{"name": rx}, {"email": rx}]
        if any(c.isdigit() for c in q):
            query["$or"].append({"cpf": {"$regex": re.escape("".join(c for c in q if c.isdigit()))}})
    users = [u async for u in db.users.find(query, {"password_hash": 0}).sort("created_at", -1).limit(200)]
    counts = {c["_id"]: c async for c in await db.orders.aggregate([
        {"$match": {"user_id": {"$in": [u["_id"] for u in users]}, "payment_status": "aprovado"}},
        {"$group": {"_id": "$user_id", "orders": {"$sum": 1}, "spent": {"$sum": "$total_cents"}}},
    ])}
    out = []
    for u in users:
        c = counts.get(u["_id"], {})
        out.append({"id": str(u["_id"]), "name": u["name"], "email": u["email"], "phone": u.get("phone"),
                    "cpf": u.get("cpf"), "cpf_verified_by": u.get("cpf_verified_by"),
                    "created_at": serialize(u.get("created_at")), "points": (u.get("loyalty") or {}).get("points", 0),
                    "paid_orders": c.get("orders", 0), "spent_cents": c.get("spent", 0)})
    return out


@router.post("/customers/{user_id}/points")
async def adjust_points(user_id: str, data: PointsAdjustIn, db: AsyncDatabase = Depends(db_dep)):
    """Crédito ou débito manual de pontos (cortesia, correção), registrado no extrato do cliente."""
    uid = oid(user_id, "cliente")
    if not await db.users.count_documents({"_id": uid}, limit=1):
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Cliente não encontrado")
    if not await loyalty.adjust(db, uid, data.points, data.reason.strip()):
        raise HTTPException(status.HTTP_409_CONFLICT, "O cliente não tem pontos suficientes para esse débito")
    u = await db.users.find_one({"_id": uid}, {"loyalty": 1})
    return {"points": (u.get("loyalty") or {}).get("points", 0)}
