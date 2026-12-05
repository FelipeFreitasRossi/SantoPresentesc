"""Frete por CEP.

Com MELHORENVIO_TOKEN configurado, as opções vêm da API do Melhor Envio (Correios PAC/SEDEX etc.).
Sem token, usa a tabela fixa do .env (Entrega padrão / Expressa) — útil em desenvolvimento.
O frete grátis (SHIPPING_FREE_FROM_CENTS) vale para a opção mais barata.
"""
import logging
import re

import httpx
from fastapi import HTTPException, status

from app.core.config import settings

log = logging.getLogger("santo.shipping")


def clean_cep(cep: str) -> str:
    return re.sub(r"\D", "", cep or "")


def _fallback_options() -> list[dict]:
    return [
        {"id": "standard", "name": "Entrega padrão", "company": "SantoPresentesc",
         "price_cents": settings.shipping_standard_cents, "days_min": 5, "days_max": 8},
        {"id": "express", "name": "Entrega expressa", "company": "SantoPresentesc",
         "price_cents": settings.shipping_express_cents, "days_min": 1, "days_max": 3},
    ]


async def _melhorenvio_options(cep: str, lines: list[dict]) -> list[dict]:
    base = "https://sandbox.melhorenvio.com.br" if settings.melhorenvio_sandbox else "https://www.melhorenvio.com.br"
    products = [
        {
            "id": str(line["product_id"]),
            "width": settings.package_width_cm,
            "height": settings.package_height_cm,
            "length": settings.package_length_cm,
            "weight": max(line.get("weight_g", 300), 10) / 1000,
            "insurance_value": line.get("reference_price_cents", line["unit_price_cents"]) / 100,
            "quantity": line["quantity"],
        }
        for line in lines
    ]
    body = {
        "from": {"postal_code": clean_cep(settings.melhorenvio_from_cep)},
        "to": {"postal_code": cep},
        "products": products,
        "options": {"receipt": False, "own_hand": False},
        "services": settings.melhorenvio_services,
    }
    headers = {
        "Authorization": f"Bearer {settings.melhorenvio_token}",
        "Accept": "application/json",
        "Content-Type": "application/json",
        # A API exige User-Agent com nome da aplicação e e-mail de contato
        "User-Agent": f"SantoPresentesc ({settings.melhorenvio_contact_email})",
    }
    async with httpx.AsyncClient(timeout=15) as client:
        r = await client.post(f"{base}/api/v2/me/shipment/calculate", json=body, headers=headers)
    if r.status_code >= 400:
        log.error("Melhor Envio %s: %s", r.status_code, r.text[:500])
        raise HTTPException(status.HTTP_502_BAD_GATEWAY, "Não foi possível calcular o frete agora. Tente novamente.")
    options = []
    for s in r.json():
        if s.get("error") or not s.get("price"):
            continue
        price = s.get("custom_price") or s.get("price")
        days = s.get("custom_delivery_time") or s.get("delivery_time") or 0
        rng = s.get("custom_delivery_range") or s.get("delivery_range") or {}
        options.append({
            "id": str(s["id"]),
            "name": s.get("name", "Entrega"),
            "company": (s.get("company") or {}).get("name", ""),
            "price_cents": round(float(price) * 100),
            "days_min": int(rng.get("min", days) or days),
            "days_max": int(rng.get("max", days) or days),
        })
    if not options:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Nenhuma transportadora atende este CEP.")
    return sorted(options, key=lambda o: o["price_cents"])


async def options_for(cep: str, lines: list[dict], subtotal_cents: int) -> list[dict]:
    cep = clean_cep(cep)
    if len(cep) != 8:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "CEP inválido")
    if settings.melhorenvio_token and settings.melhorenvio_from_cep:
        opts = await _melhorenvio_options(cep, lines)
    else:
        opts = _fallback_options()
    if subtotal_cents >= settings.shipping_free_from_cents and opts:
        cheapest = min(opts, key=lambda o: o["price_cents"])
        cheapest["original_price_cents"] = cheapest["price_cents"]
        cheapest["price_cents"] = 0
        cheapest["free"] = True
    return opts


async def resolve(cep: str, service_id: str, lines: list[dict], subtotal_cents: int) -> dict:
    """Recalcula no servidor o preço da opção escolhida (o app nunca define o valor do frete)."""
    for o in await options_for(cep, lines, subtotal_cents):
        if o["id"] == str(service_id):
            return o
    raise HTTPException(status.HTTP_400_BAD_REQUEST, "Opção de entrega indisponível para este CEP. Escolha novamente.")
