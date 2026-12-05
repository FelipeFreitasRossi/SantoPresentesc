"""Mercado Pago — Checkout Transparente pela API de Orders (o cliente paga sem sair do app).

Pix: o servidor cria uma order (POST /v1/orders) e devolve o QR Code e o "copia e cola";
     o app mostra os dois e fica conferindo até o Mercado Pago confirmar.
Cartão: o app manda os dados do cartão DIRETO para o Mercado Pago (com a chave pública) e recebe
     um token de uso único. O servidor só recebe esse token — nunca o número do cartão — e cria a order.
Confirmação: sempre pela API do Mercado Pago (resposta da order, webhook validado ou consulta ativa).
O app nunca decide sozinho que um pedido foi pago. Boleto não é aceito.
"""
import hashlib
import hmac
import logging
import math
from datetime import datetime, timedelta

import httpx
from bson import ObjectId
from fastapi import HTTPException, status
from pymongo.asynchronous.database import AsyncDatabase

from app.core.config import settings
from app.core.utils import now
from app.services import cpf as cpf_service
from app.services import realtime

log = logging.getLogger("santo.payments")
MP_API = "https://api.mercadopago.com"

# Motivos de recusa do cartão (status_detail da API de Orders), em português claro
CARD_REJECTIONS = {
    "bad_filled_card_data": "Confira os dados do cartão (número, validade e CVV).",
    "invalid_card_token": "Os dados do cartão expiraram. Digite o cartão de novo.",
    "insufficient_amount": "O cartão não tem limite suficiente. Tente outro cartão ou o Pix.",
    "card_insufficient_amount": "O cartão não tem limite suficiente. Tente outro cartão ou o Pix.",
    "amount_limit_exceeded": "O valor passa do limite do cartão. Tente outro cartão ou o Pix.",
    "required_call_for_authorize": "O banco pediu autorização. Ligue para o banco emissor, autorize a compra e tente de novo.",
    "card_disabled": "O cartão está bloqueado ou inativo. Fale com o banco ou use outro cartão.",
    "high_risk": "O pagamento foi recusado por segurança. Tente o Pix ou outro cartão.",
    "max_attempts_exceeded": "Limite de tentativas do cartão atingido. Use outro cartão ou o Pix.",
    "invalid_installments": "Este cartão não aceita esse número de parcelas.",
    "rejected_by_issuer": "O banco do cartão recusou o pagamento. Fale com o banco ou use outro cartão.",
    "rejected_by_bank": "O banco do cartão recusou o pagamento. Fale com o banco ou use outro cartão.",
    "processing_error": "Não foi possível processar o cartão agora. Tente de novo ou pague com Pix.",
}
CARD_REJECTED_DEFAULT = "O cartão recusou o pagamento. Tente outro cartão ou pague com Pix."


def enabled() -> bool:
    return bool(settings.mercadopago_access_token)


def public_config() -> dict:
    return {
        "pix_enabled": enabled(),
        "card_enabled": enabled() and bool(settings.mercadopago_public_key),
        "public_key": settings.mercadopago_public_key or None,
        "max_installments": settings.max_installments,
        "methods": ["pix", "credit_card"],
        "test_mode": settings.mercadopago_test_mode or settings.mercadopago_access_token.startswith("TEST-"),
    }


def _headers(idempotency_key: str | None = None) -> dict:
    h = {"Authorization": f"Bearer {settings.mercadopago_access_token}", "Content-Type": "application/json"}
    if idempotency_key:
        h["X-Idempotency-Key"] = idempotency_key
    return h


def _require_enabled() -> None:
    if not enabled():
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE,
                            "Pagamento online ainda não configurado na loja (MERCADOPAGO_ACCESS_TOKEN).")


def _deadline(order: dict) -> datetime:
    """Último momento para pagar: 30 min antes do cancelamento automático do pedido."""
    return order["created_at"] + timedelta(hours=settings.order_payment_timeout_hours) - timedelta(minutes=30)


def _check_payable(order: dict) -> None:
    if order.get("payment_status") != "pendente" or order.get("status") == "cancelado":
        raise HTTPException(status.HTTP_409_CONFLICT, "Este pedido não está aguardando pagamento")
    if _deadline(order) <= now() + timedelta(minutes=5):
        raise HTTPException(status.HTTP_409_CONFLICT, "O prazo para pagar este pedido terminou. Faça um novo pedido.")


def _payer(user: dict, cpf: str | None = None) -> dict:
    parts = (user.get("name") or "").strip().split()
    payer = {"email": user["email"], "first_name": parts[0] if parts else "", "last_name": " ".join(parts[1:])}
    doc = cpf_service.digits(cpf or user.get("cpf"))
    if doc:
        payer["identification"] = {"type": "CPF", "number": doc}
    return payer


def _amount(cents: int) -> str:
    return f"{cents / 100:.2f}"


def _order_body(order: dict, user: dict, payment: dict, cpf: str | None = None) -> dict:
    return {
        "type": "online",
        "processing_mode": "automatic",
        "total_amount": _amount(order["total_cents"]),
        "external_reference": str(order["_id"]),
        "description": f"Pedido {order['number']} - SantoPresentesc",
        "payer": _payer(user, cpf),
        "transactions": {"payments": [{"amount": _amount(order["total_cents"]), **payment}]},
    }


async def _mp(method: str, path: str, body: dict | None = None, idempotency_key: str | None = None) -> tuple[int, dict]:
    async with httpx.AsyncClient(timeout=30) as client:
        r = await client.request(method, f"{MP_API}{path}", json=body, headers=_headers(idempotency_key))
    try:
        data = r.json()
    except Exception:
        data = {}
    if r.status_code >= 400:
        log.warning("Mercado Pago %s %s → %s: %s", method, path, r.status_code, r.text[:800])
    return r.status_code, data if isinstance(data, dict) else {}


def summarize(mp_order: dict) -> dict:
    """Resumo de uma order do Mercado Pago: status, detalhe, valores e dados do Pix."""
    payments_ = ((mp_order.get("transactions") or {}).get("payments")) or [{}]
    pay = payments_[0] or {}
    pm = pay.get("payment_method") or {}
    paid = pay.get("paid_amount") or mp_order.get("total_paid_amount") or pay.get("amount") or 0
    return {
        "id": mp_order.get("id"),
        "status": mp_order.get("status"),
        "detail": mp_order.get("status_detail") or pay.get("status_detail"),
        "payment_status": pay.get("status"),
        "payment_id": pay.get("id"),
        "external_reference": mp_order.get("external_reference"),
        "paid_cents": round(float(paid) * 100),
        "method": pm.get("id"),
        "type": pm.get("type"),
        "qr_code": pm.get("qr_code"),
        "qr_code_base64": pm.get("qr_code_base64"),
        "ticket_url": pm.get("ticket_url"),
    }


def _error_detail(data: dict) -> str | None:
    errs = data.get("errors") or []
    if errs and isinstance(errs[0], dict):
        details = errs[0].get("details") or []
        return str(errs[0].get("code") or (details[0] if details else "") or "") or None
    return None


async def _create_mp_order(db: AsyncDatabase, order: dict, body: dict, key: str) -> dict:
    code, data = await _mp("POST", "/v1/orders", body, key)
    # Uma order recusada pode voltar com o corpo da order (status failed) ou só com "errors"
    if data.get("id") and data.get("transactions"):
        await db.orders.update_one({"_id": order["_id"]}, {"$addToSet": {"mp_orders": data["id"]}})
        return summarize(data)
    if code >= 500 or code == 429:
        raise HTTPException(status.HTTP_502_BAD_GATEWAY, "Não foi possível processar o pagamento agora. Tente novamente.")
    detail = _error_detail(data) or ""
    msg = str((data.get("errors") or [{}])[0].get("message") or data.get("message") or "")
    if "identification" in msg.lower() or "cpf" in msg.lower():
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "CPF do pagador inválido. Confira o CPF.")
    return {"id": None, "status": "failed", "detail": detail, "http": code, "message": msg}


async def _cancel_mp_order(mp_order_id: str) -> bool:
    """Cancela um Pix ainda não pago (para não existirem duas cobranças abertas do mesmo pedido)."""
    code, _ = await _mp("POST", f"/v1/orders/{mp_order_id}/cancel", None, f"cancel-{mp_order_id}")
    return code < 400


def _pix_public(pix: dict) -> dict:
    return {k: pix.get(k) for k in ("payment_id", "qr_code", "qr_code_base64", "ticket_url", "expires_at")}


async def pay_pix(db: AsyncDatabase, order: dict, user: dict) -> dict:
    """Gera (ou reaproveita) o Pix do pedido e devolve QR Code + copia e cola."""
    _require_enabled()
    _check_payable(order)
    pix = order.get("pix")
    if pix and pix.get("expires_at") and pix["expires_at"] > now() + timedelta(minutes=2):
        return {"status": "pending", "pix": _pix_public(pix)}

    # Pix anterior vencido? Antes de gerar outro, confere se ele não foi pago no último instante.
    if pix and await sync_order(db, order):
        return {"status": "approved"}

    # O Mercado Pago exige validade mínima de 30 min para o Pix
    left = (_deadline(order) - now()).total_seconds() / 60
    minutes = min(max(30, settings.pix_expiration_minutes), math.floor(left))
    if minutes < 30:
        raise HTTPException(status.HTTP_409_CONFLICT, "O prazo para pagar este pedido está acabando. Pague com cartão ou faça um novo pedido.")
    expires_at = now() + timedelta(minutes=minutes)
    attempt = int(order.get("pix_attempts", 0)) + 1
    body = _order_body(order, user, {
        "payment_method": {"id": "pix", "type": "bank_transfer"},
        "expiration_time": f"PT{minutes}M",
    })
    mp = await _create_mp_order(db, order, body, f"pix-{order['_id']}-{attempt}")
    if not mp.get("qr_code"):
        log.error("Pix sem QR Code na resposta do Mercado Pago: %s", mp)
        raise HTTPException(status.HTTP_502_BAD_GATEWAY, "Não foi possível gerar o Pix. Tente novamente.")
    new_pix = {
        "payment_id": str(mp["id"]),
        "qr_code": mp["qr_code"],
        "qr_code_base64": mp.get("qr_code_base64"),
        "ticket_url": mp.get("ticket_url"),
        "expires_at": expires_at,
        "created_at": now(),
    }
    await db.orders.update_one({"_id": order["_id"]},
                               {"$set": {"pix": new_pix, "payment_method": "pix", "updated_at": now()},
                                "$inc": {"pix_attempts": 1}})
    return {"status": "pending", "pix": _pix_public(new_pix)}


async def installments(bin_: str, amount_cents: int) -> dict:
    """Bandeira e parcelas para os primeiros dígitos do cartão (consulta com a chave secreta, no servidor)."""
    _require_enabled()
    bin_ = cpf_service.digits(bin_)[:8]
    if len(bin_) < 6:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Digite os primeiros números do cartão")
    async with httpx.AsyncClient(timeout=15) as client:
        r = await client.get(f"{MP_API}/v1/payment_methods/installments", headers=_headers(),
                             params={"bin": bin_, "amount": round(amount_cents / 100, 2), "locale": "pt-BR"})
    if r.status_code >= 400:
        log.warning("Parcelas %s: %s", r.status_code, r.text[:300])
        raise HTTPException(status.HTTP_502_BAD_GATEWAY, "Não foi possível consultar as parcelas")
    options = [o for o in r.json() if o.get("payment_type_id") == "credit_card"]
    if not options:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Cartão não reconhecido. Aceitamos cartão de crédito.")
    o = options[0]
    costs = [
        {"installments": c["installments"], "installment_amount": c.get("installment_amount"),
         "total_amount": c.get("total_amount"), "rate": c.get("installment_rate", 0),
         "message": c.get("recommended_message")}
        for c in o.get("payer_costs", []) if c.get("installments", 1) <= settings.max_installments
    ]
    return {
        "payment_method_id": o.get("payment_method_id"),
        "issuer_id": str((o.get("issuer") or {}).get("id") or "") or None,
        "issuer_name": (o.get("issuer") or {}).get("name"),
        "thumbnail": o.get("secure_thumbnail") or o.get("thumbnail"),
        "payer_costs": costs or [{"installments": 1, "installment_amount": amount_cents / 100,
                                  "total_amount": amount_cents / 100, "rate": 0, "message": None}],
    }


async def pay_card(db: AsyncDatabase, order: dict, user: dict, data) -> dict:
    _require_enabled()
    _check_payable(order)
    if int(order.get("card_attempts", 0)) >= settings.max_card_attempts:
        raise HTTPException(status.HTTP_429_TOO_MANY_REQUESTS,
                            "Muitas tentativas com cartão neste pedido. Pague com Pix ou fale com a loja.")
    holder_cpf = data.cardholder_cpf or user.get("cpf")
    if holder_cpf and not cpf_service.is_valid(holder_cpf):
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "CPF do titular do cartão inválido")
    if data.installments > settings.max_installments:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, f"Parcelamos em até {settings.max_installments}x")

    # Fecha um Pix aberto deste pedido antes de cobrar no cartão (evita pagamento em dobro).
    pix = order.get("pix")
    if pix and pix.get("payment_id") and pix.get("expires_at") and pix["expires_at"] > now():
        if not await _cancel_mp_order(pix["payment_id"]) and await sync_order(db, order):
            return {"status": "approved", "message": "Este pedido já foi pago com Pix."}
        await db.orders.update_one({"_id": order["_id"]}, {"$unset": {"pix": ""}})

    await db.orders.update_one({"_id": order["_id"]}, {"$inc": {"card_attempts": 1}})
    body = _order_body(order, user, {
        "payment_method": {
            "id": data.payment_method_id,
            "type": "credit_card",
            "token": data.token,
            "installments": data.installments,
        },
    }, holder_cpf)
    key = f"card-{order['_id']}-{hashlib.sha256(data.token.encode()).hexdigest()[:24]}"
    mp = await _create_mp_order(db, order, body, key)
    st = mp.get("status")
    await db.orders.update_one({"_id": order["_id"]}, {"$set": {
        "payment_method": "credit_card", "updated_at": now(),
        "last_card_status": {"status": st, "detail": mp.get("detail"), "at": now()}}})
    if st == "processed":
        fresh = await db.orders.find_one({"_id": order["_id"]})
        if await _apply(db, fresh, mp):
            return {"status": "approved", "message": "Pagamento aprovado!"}
    if st in ("processing", "action_required", "created"):
        return {"status": "pending", "message": "Pagamento em análise. Avisaremos assim que for confirmado."}
    return {"status": "rejected", "message": CARD_REJECTIONS.get(mp.get("detail") or "", CARD_REJECTED_DEFAULT)}


async def _get_mp_order(mp_order_id: str) -> dict | None:
    code, data = await _mp("GET", f"/v1/orders/{mp_order_id}")
    return summarize(data) if code < 400 and data.get("id") else None


async def _apply(db: AsyncDatabase, order: dict, mp: dict) -> bool:
    """Aprova o pedido se a order do Mercado Pago estiver paga (processed/accredited) e com o valor certo."""
    from app.services import orders  # import tardio evita ciclo

    if mp.get("status") != "processed" or mp.get("external_reference") != str(order["_id"]):
        return False
    if mp.get("detail") not in (None, "accredited"):
        return False  # processed com refunded/partially_refunded não aprova
    paid = mp.get("paid_cents") or 0
    if paid < order["total_cents"]:
        log.error("Pedido %s: valor pago (%s) menor que o total (%s)", order["number"], paid, order["total_cents"])
        return False
    info = {
        "provider": "mercadopago",
        "id": str(mp.get("id")),
        "payment_id": str(mp.get("payment_id") or ""),
        "method": mp.get("method"),
        "type": mp.get("type"),
        "amount_cents": paid,
        "approved_at": now().isoformat(),
    }
    if order.get("status") == "cancelado" and order.get("payment_status") != "aprovado":
        # Pagamento que chegou depois do cancelamento: não some em silêncio — fica marcado para a loja
        # estornar no Mercado Pago ou reativar o pedido manualmente.
        await db.orders.update_one(
            {"_id": order["_id"], "payment_status": {"$ne": "pago_apos_cancelamento"}},
            {"$set": {"payment_status": "pago_apos_cancelamento", "payment_info": info, "updated_at": now()}})
        log.error("Pedido %s foi pago DEPOIS de cancelado (pagamento %s). Estorne no Mercado Pago ou reative.",
                  order["number"], info["id"])
        realtime.order_changed(db, order["_id"], "late_payment")
        return True
    try:
        await orders.approve_payment(db, order["_id"], "mercadopago", info)
        log.info("Pedido %s pago (%s)", order["number"], info["method"])
    except HTTPException:
        # Já aprovado antes. Se foi por OUTRO pagamento, o cliente pagou duas vezes: marca para a loja estornar.
        current = await db.orders.find_one({"_id": order["_id"]}, {"payment_info": 1})
        paid_id = ((current or {}).get("payment_info") or {}).get("id")
        if paid_id and paid_id != info["id"]:
            res = await db.orders.update_one({"_id": order["_id"]}, {"$addToSet": {"extra_payments": info}})
            if res.modified_count:
                realtime.order_changed(db, order["_id"], "duplicate_payment")
            log.error("Pedido %s recebeu um segundo pagamento (%s). Estorne no Mercado Pago.", order["number"], info["id"])
    return True


async def sync_order(db: AsyncDatabase, order: dict) -> bool:
    """Consulta no Mercado Pago as orders deste pedido e aprova se alguma estiver paga. Retorna True se pago."""
    if order.get("payment_status") == "aprovado":
        return True
    if not enabled():
        return False
    for mp_id in reversed(order.get("mp_orders") or []):
        mp = await _get_mp_order(mp_id)
        if mp and await _apply(db, order, mp):
            return True
    return False


def valid_signature(x_signature: str | None, x_request_id: str | None, data_id: str | None) -> bool:
    """Valida o cabeçalho x-signature (HMAC-SHA256 do manifest `id:..;request-id:..;ts:..;`)."""
    secret = settings.mercadopago_webhook_secret
    if not secret:
        return True  # sem segredo configurado, a segurança vem da consulta à API (o pagamento é sempre buscado lá)
    if not x_signature:
        return False
    parts = dict(p.strip().split("=", 1) for p in x_signature.split(",") if "=" in p)
    ts, v1 = parts.get("ts"), parts.get("v1")
    if not ts or not v1:
        return False
    manifest = ""
    if data_id:
        manifest += f"id:{data_id.lower() if data_id.isalnum() else data_id};"
    if x_request_id:
        manifest += f"request-id:{x_request_id};"
    manifest += f"ts:{ts};"
    expected = hmac.new(secret.encode(), manifest.encode(), hashlib.sha256).hexdigest()
    return hmac.compare_digest(expected, v1)


async def handle_webhook(db: AsyncDatabase, topic: str | None, data_id: str | None) -> None:
    """Notificação de order (tópico "order"). O status é sempre buscado na API, nunca lido do corpo."""
    if topic not in ("order", "orders", "orders_v2", None) or not data_id or not enabled():
        return
    mp = await _get_mp_order(data_id)
    if not mp:
        return
    ref = mp.get("external_reference")
    try:
        order = await db.orders.find_one({"_id": ObjectId(ref)}) if ref else None
    except Exception:
        order = None
    if not order:
        log.warning("Webhook: order %s sem pedido correspondente (%s)", data_id, ref)
        return
    refunded = mp.get("status") in ("refunded", "charged_back") or mp.get("detail") in ("refunded", "charged_back")
    if refunded and order.get("payment_status") == "aprovado":
        await db.orders.update_one({"_id": order["_id"]}, {"$set": {"payment_status": "estornado", "updated_at": now()}})
        log.warning("Pedido %s teve o pagamento estornado no Mercado Pago", order["number"])
        return
    await _apply(db, order, mp)
