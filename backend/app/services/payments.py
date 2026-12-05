"""Mercado Pago — Checkout Transparente (o cliente paga sem sair do app).

Pix: o servidor cria o pagamento em /v1/payments e devolve o QR Code e o "copia e cola";
     o app mostra os dois e fica conferindo até o Mercado Pago confirmar.
Cartão: o app manda os dados do cartão DIRETO para o Mercado Pago (com a chave pública) e recebe
     um token de uso único. O servidor só recebe esse token — nunca o número do cartão — e cria o pagamento.
Confirmação: sempre pela API do Mercado Pago (resposta do pagamento, webhook validado ou consulta ativa).
O app nunca decide sozinho que um pedido foi pago. Boleto não é aceito.
"""
import hashlib
import hmac
import logging
from datetime import datetime, timedelta

import httpx
from bson import ObjectId
from fastapi import HTTPException, status
from pymongo.asynchronous.database import AsyncDatabase

from app.core.config import settings
from app.core.utils import now
from app.services import cpf as cpf_service

log = logging.getLogger("santo.payments")
MP_API = "https://api.mercadopago.com"

# Motivos de recusa do cartão, em português claro
CARD_REJECTIONS = {
    "cc_rejected_bad_filled_card_number": "Confira o número do cartão.",
    "cc_rejected_bad_filled_date": "Confira a data de validade do cartão.",
    "cc_rejected_bad_filled_security_code": "Confira o código de segurança (CVV).",
    "cc_rejected_bad_filled_other": "Confira os dados do cartão.",
    "cc_rejected_insufficient_amount": "O cartão não tem limite suficiente. Tente outro cartão ou o Pix.",
    "cc_rejected_call_for_authorize": "O banco pediu autorização. Ligue para o banco emissor, autorize a compra e tente de novo.",
    "cc_rejected_card_disabled": "O cartão está bloqueado ou inativo. Fale com o banco ou use outro cartão.",
    "cc_rejected_duplicated_payment": "Você já fez um pagamento igual há pouco. Use outro cartão ou o Pix.",
    "cc_rejected_high_risk": "O pagamento foi recusado por segurança. Tente o Pix ou outro cartão.",
    "cc_rejected_max_attempts": "Limite de tentativas do cartão atingido. Use outro cartão ou o Pix.",
    "cc_rejected_invalid_installments": "Este cartão não aceita esse número de parcelas.",
    "cc_rejected_card_error": "O cartão não pôde ser processado. Tente outro cartão ou o Pix.",
    "cc_rejected_blacklist": "O pagamento não pôde ser processado. Tente outro cartão ou o Pix.",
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
        "test_mode": settings.mercadopago_access_token.startswith("TEST-"),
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


def _base_body(order: dict) -> dict:
    body = {
        "transaction_amount": round(order["total_cents"] / 100, 2),
        "description": f"Pedido {order['number']} - SantoPresentesc",
        "external_reference": str(order["_id"]),
        "statement_descriptor": settings.store_statement_descriptor[:22],
        "metadata": {"order_number": order["number"]},
    }
    if settings.public_base.startswith("https://"):
        # O Mercado Pago só entrega webhooks para endereços públicos em HTTPS
        body["notification_url"] = f"{settings.public_base}/api/payments/webhook"
    return body


async def _post_payment(body: dict, idempotency_key: str) -> dict:
    async with httpx.AsyncClient(timeout=30) as client:
        r = await client.post(f"{MP_API}/v1/payments", json=body, headers=_headers(idempotency_key))
    data = {}
    try:
        data = r.json()
    except Exception:
        pass
    if r.status_code >= 400:
        log.error("Mercado Pago /v1/payments %s: %s", r.status_code, r.text[:800])
        msg = str(data.get("message") or "")
        if "identification" in msg or "cpf" in msg.lower():
            raise HTTPException(status.HTTP_400_BAD_REQUEST, "CPF do pagador inválido. Confira o CPF.")
        if r.status_code in (400, 404) and "token" in msg.lower():
            raise HTTPException(status.HTTP_400_BAD_REQUEST, "Os dados do cartão expiraram. Digite o cartão de novo.")
        raise HTTPException(status.HTTP_502_BAD_GATEWAY, "Não foi possível processar o pagamento agora. Tente novamente.")
    return data


async def _cancel_mp_payment(payment_id: str) -> dict | None:
    """Cancela um Pix ainda não pago (para não existirem duas cobranças abertas do mesmo pedido)."""
    async with httpx.AsyncClient(timeout=15) as client:
        r = await client.put(f"{MP_API}/v1/payments/{payment_id}", json={"status": "cancelled"}, headers=_headers())
    if r.status_code >= 400:
        log.warning("Não foi possível cancelar o Pix %s (%s): %s", payment_id, r.status_code, r.text[:300])
        return None
    return r.json()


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

    expires_at = min(now() + timedelta(minutes=settings.pix_expiration_minutes), _deadline(order))
    attempt = int(order.get("pix_attempts", 0)) + 1
    body = {
        **_base_body(order),
        "payment_method_id": "pix",
        "payer": _payer(user),
        "date_of_expiration": expires_at.isoformat(timespec="milliseconds"),
    }
    data = await _post_payment(body, f"pix-{order['_id']}-{attempt}")
    tx = (data.get("point_of_interaction") or {}).get("transaction_data") or {}
    if not tx.get("qr_code"):
        log.error("Pix sem QR Code na resposta do Mercado Pago: %s", str(data)[:500])
        raise HTTPException(status.HTTP_502_BAD_GATEWAY, "Não foi possível gerar o Pix. Tente novamente.")
    new_pix = {
        "payment_id": str(data.get("id")),
        "qr_code": tx.get("qr_code"),
        "qr_code_base64": tx.get("qr_code_base64"),
        "ticket_url": tx.get("ticket_url"),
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
        cancelled = await _cancel_mp_payment(pix["payment_id"])
        if cancelled is None and await sync_order(db, order):
            return {"status": "approved", "message": "Este pedido já foi pago com Pix."}
        await db.orders.update_one({"_id": order["_id"]}, {"$unset": {"pix": ""}})

    await db.orders.update_one({"_id": order["_id"]}, {"$inc": {"card_attempts": 1}})
    body = {
        **_base_body(order),
        "token": data.token,
        "installments": data.installments,
        "payment_method_id": data.payment_method_id,
        "payer": _payer(user, holder_cpf),
        "binary_mode": True,  # aprovado ou recusado na hora, sem "em análise"
    }
    if data.issuer_id:
        body["issuer_id"] = int(data.issuer_id) if str(data.issuer_id).isdigit() else data.issuer_id
    payment = await _post_payment(body, f"card-{order['_id']}-{hashlib.sha256(data.token.encode()).hexdigest()[:24]}")
    st = payment.get("status")
    await db.orders.update_one({"_id": order["_id"]}, {"$set": {"payment_method": "credit_card", "updated_at": now(),
                                                                "last_card_status": {"status": st, "detail": payment.get("status_detail"),
                                                                                     "at": now()}}})
    if st == "approved":
        fresh = await db.orders.find_one({"_id": order["_id"]})
        await _apply(db, fresh, payment)
        return {"status": "approved", "message": "Pagamento aprovado!"}
    if st in ("in_process", "pending", "authorized"):
        return {"status": "pending", "message": "Pagamento em análise. Avisaremos assim que for confirmado."}
    return {"status": "rejected", "message": CARD_REJECTIONS.get(payment.get("status_detail"), CARD_REJECTED_DEFAULT)}


async def _get_payment(payment_id: str) -> dict | None:
    async with httpx.AsyncClient(timeout=15) as client:
        r = await client.get(f"{MP_API}/v1/payments/{payment_id}", headers=_headers())
    if r.status_code >= 400:
        log.warning("Pagamento %s não encontrado no Mercado Pago (%s)", payment_id, r.status_code)
        return None
    return r.json()


async def _search_payments(order_id: str) -> list[dict]:
    async with httpx.AsyncClient(timeout=15) as client:
        r = await client.get(f"{MP_API}/v1/payments/search", headers=_headers(),
                             params={"external_reference": order_id, "sort": "date_created", "criteria": "desc"})
    if r.status_code >= 400:
        log.warning("Busca de pagamentos falhou (%s): %s", r.status_code, r.text[:300])
        return []
    return r.json().get("results", [])


async def _apply(db: AsyncDatabase, order: dict, payment: dict) -> bool:
    """Aprova o pedido se o pagamento do Mercado Pago estiver aprovado e com o valor certo."""
    from app.services import orders  # import tardio evita ciclo

    if payment.get("status") != "approved" or payment.get("external_reference") != str(order["_id"]):
        return False
    paid = round(float(payment.get("transaction_amount", 0)) * 100)
    if paid < order["total_cents"]:
        log.error("Pedido %s: valor pago (%s) menor que o total (%s)", order["number"], paid, order["total_cents"])
        return False
    info = {
        "provider": "mercadopago",
        "id": str(payment.get("id")),
        "method": payment.get("payment_method_id"),
        "type": payment.get("payment_type_id"),
        "amount_cents": paid,
        "approved_at": payment.get("date_approved"),
    }
    if order.get("status") == "cancelado" and order.get("payment_status") != "aprovado":
        # Pagamento que chegou depois do cancelamento: não some em silêncio — fica marcado para a loja
        # estornar no Mercado Pago ou reativar o pedido manualmente.
        await db.orders.update_one(
            {"_id": order["_id"], "payment_status": {"$ne": "pago_apos_cancelamento"}},
            {"$set": {"payment_status": "pago_apos_cancelamento", "payment_info": info, "updated_at": now()}})
        log.error("Pedido %s foi pago DEPOIS de cancelado (pagamento %s). Estorne no Mercado Pago ou reative.",
                  order["number"], info["id"])
        return True
    try:
        await orders.approve_payment(db, order["_id"], "mercadopago", info)
        log.info("Pedido %s pago (%s)", order["number"], info["method"])
    except HTTPException:
        # Já aprovado antes. Se foi por OUTRO pagamento, o cliente pagou duas vezes: marca para a loja estornar.
        current = await db.orders.find_one({"_id": order["_id"]}, {"payment_info": 1})
        paid_id = ((current or {}).get("payment_info") or {}).get("id")
        if paid_id and paid_id != info["id"]:
            await db.orders.update_one({"_id": order["_id"]}, {"$addToSet": {"extra_payments": info}})
            log.error("Pedido %s recebeu um segundo pagamento (%s). Estorne no Mercado Pago.", order["number"], info["id"])
    return True


async def sync_order(db: AsyncDatabase, order: dict) -> bool:
    """Consulta o Mercado Pago e aprova o pedido se houver pagamento aprovado. Retorna True se pago."""
    if order.get("payment_status") == "aprovado":
        return True
    if not enabled():
        return False
    for payment in await _search_payments(str(order["_id"])):
        if await _apply(db, order, payment):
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
    if topic not in ("payment", None) or not data_id or not enabled():
        return
    payment = await _get_payment(data_id)
    if not payment:
        return
    ref = payment.get("external_reference")
    try:
        order = await db.orders.find_one({"_id": ObjectId(ref)}) if ref else None
    except Exception:
        order = None
    if not order:
        log.warning("Webhook: pagamento %s sem pedido correspondente (%s)", data_id, ref)
        return
    if payment.get("status") in ("refunded", "charged_back") and order.get("payment_status") == "aprovado":
        await db.orders.update_one({"_id": order["_id"]}, {"$set": {"payment_status": "estornado", "updated_at": now()}})
        log.warning("Pedido %s teve o pagamento estornado no Mercado Pago", order["number"])
        return
    await _apply(db, order, payment)
