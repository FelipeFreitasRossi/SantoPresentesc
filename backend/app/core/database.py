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
    await db.loyalty_transactions.create_index([("user_id", ASCENDING), ("created_at", DESCENDING)])
    log.info("Índices verificados")
