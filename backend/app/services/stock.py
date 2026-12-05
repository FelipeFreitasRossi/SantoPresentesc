"""Estoque por tamanho.

Produto com tamanhos: `sizes = [{"size": "P", "stock": 4}, ...]` e `stock` = soma de todos.
Produto sem tamanhos: só `stock`.
As reservas são updates atômicos condicionais: nunca vendem acima do disponível.
"""
from bson import ObjectId
from pymongo.asynchronous.database import AsyncDatabase


def available(product: dict, size: str | None) -> int:
    sizes = product.get("sizes") or []
    if sizes:
        for s in sizes:
            if s["size"] == size:
                return int(s["stock"])
        return 0
    return int(product.get("stock", 0))


def total_stock(sizes: list[dict], fallback: int = 0) -> int:
    return sum(int(s["stock"]) for s in sizes) if sizes else fallback


async def reserve(db: AsyncDatabase, product_id: ObjectId, size: str | None, qty: int) -> bool:
    if size:
        res = await db.products.update_one(
            {"_id": product_id, "sizes": {"$elemMatch": {"size": size, "stock": {"$gte": qty}}}},
            {"$inc": {"sizes.$.stock": -qty, "stock": -qty}},
        )
    else:
        res = await db.products.update_one(
            {"_id": product_id, "stock": {"$gte": qty}, "$or": [{"sizes": {"$size": 0}}, {"sizes": {"$exists": False}}]},
            {"$inc": {"stock": -qty}},
        )
    return res.modified_count == 1


async def release(db: AsyncDatabase, product_id: ObjectId, size: str | None, qty: int) -> None:
    if size:
        await db.products.update_one(
            {"_id": product_id, "sizes.size": size},
            {"$inc": {"sizes.$.stock": qty, "stock": qty}},
        )
    else:
        await db.products.update_one({"_id": product_id}, {"$inc": {"stock": qty}})
