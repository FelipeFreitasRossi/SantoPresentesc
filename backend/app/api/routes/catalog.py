import re
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pymongo.asynchronous.database import AsyncDatabase

from app.api.deps import db_dep
from app.core.utils import serialize

router = APIRouter(tags=["catálogo"])

SORTS = {
    "relevance": [("featured", -1), ("sold_count", -1)],
    "popular": [("sold_count", -1)],
    "newest": [("created_at", -1)],
    "price_asc": [("effective_price_cents", 1)],
    "price_desc": [("effective_price_cents", -1)],
}


@router.get("/categories")
async def categories(db: AsyncDatabase = Depends(db_dep)):
    docs = [c async for c in db.categories.find({}).sort("order", 1)]
    return serialize(docs)


@router.get("/products")
async def list_products(
    db: AsyncDatabase = Depends(db_dep),
    category: str | None = None,
    q: str | None = Query(default=None, max_length=80),
    min_price: int | None = Query(default=None, ge=0, description="centavos"),
    max_price: int | None = Query(default=None, ge=0, description="centavos"),
    featured: bool | None = None,
    on_sale: bool | None = None,
    sort: Literal["relevance", "popular", "newest", "price_asc", "price_desc"] = "relevance",
    page: int = Query(default=1, ge=1),
    limit: int = Query(default=24, ge=1, le=60),
):
    match: dict = {"active": True}
    if category:
        match["category_slug"] = category
    if featured is not None:
        match["featured"] = featured
    if on_sale:
        match["promo_price_cents"] = {"$ne": None}
    if q:
        rx = re.compile(re.escape(q.strip()), re.IGNORECASE)
        match["$or"] = [{"name": rx}, {"description": rx}, {"category_slug": rx}]

    pipeline: list = [
        {"$match": match},
        {"$addFields": {"effective_price_cents": {"$ifNull": ["$promo_price_cents", "$price_cents"]}}},
    ]
    price_q = {}
    if min_price is not None:
        price_q["$gte"] = min_price
    if max_price is not None:
        price_q["$lte"] = max_price
    if price_q:
        pipeline.append({"$match": {"effective_price_cents": price_q}})

    sort_spec = dict(SORTS[sort] + [("_id", 1)])
    pipeline += [{"$facet": {
        "items": [{"$sort": sort_spec}, {"$skip": (page - 1) * limit}, {"$limit": limit}],
        "total": [{"$count": "n"}],
    }}]
    result = await (await db.products.aggregate(pipeline)).to_list(1)
    facet = result[0] if result else {"items": [], "total": []}
    total = facet["total"][0]["n"] if facet["total"] else 0
    return {"items": serialize(facet["items"]), "total": total, "page": page, "limit": limit}


@router.get("/rewards")
async def rewards(db: AsyncDatabase = Depends(db_dep)):
    """Catálogo de resgate do Santo Club: peças que podem ser trocadas por pontos."""
    docs = [p async for p in db.products.find({"active": True, "points_price": {"$gt": 0}, "stock": {"$gt": 0}})
            .sort("points_price", 1).limit(60)]
    return serialize(docs)


@router.get("/products/{slug}")
async def product_detail(slug: str, db: AsyncDatabase = Depends(db_dep)):
    p = await db.products.find_one({"slug": slug, "active": True})
    if not p:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Produto não encontrado")
    related = [r async for r in db.products.find(
        {"category_slug": p["category_slug"], "active": True, "_id": {"$ne": p["_id"]}}).limit(4)]
    return {"product": serialize(p), "related": serialize(related)}
