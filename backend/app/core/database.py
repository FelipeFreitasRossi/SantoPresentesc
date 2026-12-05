import logging

from pymongo import ASCENDING, DESCENDING, TEXT, AsyncMongoClient
from pymongo.asynchronous.database import AsyncDatabase

from app.core.config import settings

log = logging.getLogger("santo.db")

_client: AsyncMongoClient | None = None


def get_client() -> AsyncMongoClient:
    global _client
    if _client is None:
        _client = AsyncMongoClient(settings.mongodb_uri, tz_aware=True, serverSelectionTimeoutMS=8000)
    return _client


def get_db() -> AsyncDatabase:
    return get_client()[settings.mongodb_db]


async def close_client() -> None:
    global _client
    if _client is not None:
        await _client.close()
        _client = None


async def create_indexes() -> None:
    db = get_db()
    await db.users.create_index([("email", ASCENDING)], unique=True)
    # Um CPF por conta (contas antigas sem CPF não entram no índice)
    await db.users.create_index([("cpf", ASCENDING)], unique=True, name="cpf_unique",
                                partialFilterExpression={"cpf": {"$type": "string"}})
    # Cupom: uma vez por pessoa (por conta e por CPF)
    await db.coupon_uses.create_index([("coupon_id", ASCENDING), ("user_id", ASCENDING)], unique=True)
    await db.coupon_uses.create_index([("coupon_id", ASCENDING), ("cpf", ASCENDING)], unique=True,
                                      name="coupon_cpf_unique", partialFilterExpression={"cpf": {"$type": "string"}})
    await db.coupon_uses.create_index([("order_id", ASCENDING)])
    await db.categories.create_index([("slug", ASCENDING)], unique=True)
    await db.products.create_index([("slug", ASCENDING)], unique=True)
    await db.products.create_index([("category_slug", ASCENDING), ("active", ASCENDING)])
    await db.products.create_index([("sold_count", DESCENDING)])
    await db.products.create_index([("created_at", DESCENDING)])
    await db.products.create_index([("name", TEXT), ("description", TEXT)], default_language="portuguese")
    await db.favorites.create_index([("user_id", ASCENDING), ("product_id", ASCENDING)], unique=True)
    await db.orders.create_index([("user_id", ASCENDING), ("created_at", DESCENDING)])
    await db.orders.create_index([("number", ASCENDING)], unique=True)
    await db.coupons.create_index([("code", ASCENDING)], unique=True)
    await db.orders.create_index([("payment_status", ASCENDING), ("created_at", ASCENDING)])
    await db.password_resets.create_index([("user_id", ASCENDING)])
    await db.password_resets.create_index([("expires_at", ASCENDING)], expireAfterSeconds=0)
    await db.loyalty_transactions.create_index([("user_id", ASCENDING), ("created_at", DESCENDING)])
    log.info("Índices verificados")
