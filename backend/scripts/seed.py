"""Popula categorias, produtos e cupons iniciais (upsert por slug/código — pode rodar mais de uma vez).

Uso (dentro de backend/):  python -m scripts.seed
"""
import asyncio
import json
from datetime import datetime, timedelta, timezone
from pathlib import Path

from app.core.database import close_client, create_indexes, get_db

DATA = json.loads((Path(__file__).parent / "seed_data.json").read_text(encoding="utf-8"))


async def main() -> None:
    db = get_db()
    await create_indexes()
    base = datetime.now(timezone.utc)

    for c in DATA["categories"]:
        await db.categories.update_one({"slug": c["slug"]}, {"$set": c}, upsert=True)

    for i, p in enumerate(DATA["products"]):
        doc = {**p, "active": True}
        await db.products.update_one(
            {"slug": p["slug"]},
            {"$set": doc, "$unset": {"variants": ""},
             "$setOnInsert": {"sold_count": 0, "created_at": base - timedelta(days=i)}},
            upsert=True)

    for c in DATA["coupons"]:
        await db.coupons.update_one({"code": c["code"]},
                                    {"$set": c, "$setOnInsert": {"uses": 0, "created_at": base}}, upsert=True)

    print(f"OK: {len(DATA['categories'])} categorias, {len(DATA['products'])} produtos, "
          f"{len(DATA['coupons'])} cupom(ns)")
    await close_client()


if __name__ == "__main__":
    asyncio.run(main())
