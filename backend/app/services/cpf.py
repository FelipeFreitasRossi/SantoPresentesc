"""Verificação de CPF.

Três camadas:
1. Dígitos verificadores (algoritmo oficial) — barra números inventados como 123.456.789-00.
2. Um CPF por conta (índice único no banco) — a mesma pessoa não cria várias contas para repetir cupom.
3. Consulta à Receita Federal pela API Consulta CPF do Serpro (quando SERPRO_CONSUMER_KEY/SECRET
   estiverem configurados): o CPF precisa existir, estar REGULAR, a data de nascimento precisa bater
   e o nome informado precisa ser o do titular.
"""
import base64
import logging
import time
import unicodedata
from datetime import date

import httpx
from fastapi import HTTPException, status

from app.core.config import settings

log = logging.getLogger("santo.cpf")

_token: dict = {"value": None, "expires": 0.0}


def digits(value: str | None) -> str:
    return "".join(c for c in (value or "") if c.isdigit())


def is_valid(cpf: str) -> bool:
    cpf = digits(cpf)
    if len(cpf) != 11 or cpf == cpf[0] * 11:
        return False
    for size in (9, 10):
        total = sum(int(cpf[i]) * (size + 1 - i) for i in range(size))
        check = (total * 10) % 11 % 10
        if check != int(cpf[size]):
            return False
    return True


def mask(cpf: str | None) -> str | None:
    cpf = digits(cpf)
    if len(cpf) != 11:
        return None
    return f"***.{cpf[3:6]}.{cpf[6:9]}-**"


def _norm(text: str) -> list[str]:
    text = unicodedata.normalize("NFD", text or "")
    text = "".join(c for c in text if unicodedata.category(c) != "Mn").lower()
    words = "".join(c if c.isalpha() or c == " " else " " for c in text).split()
    return [w for w in words if w not in {"de", "da", "do", "das", "dos", "e"}]


def name_matches(informed: str, official: str) -> bool:
    """O primeiro nome precisa ser igual e todos os outros nomes informados precisam existir no nome oficial.
    Aceita nome abreviado ("Maria Silva" para "Maria Aparecida da Silva")."""
    a, b = _norm(informed), _norm(official)
    if not a or not b or a[0] != b[0]:
        return False
    return all(w in b for w in a[1:])


def check_age(birth: date) -> None:
    today = date.today()
    age = today.year - birth.year - ((today.month, today.day) < (birth.month, birth.day))
    if birth > today or age > 120:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Data de nascimento inválida")
    if age < 16:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "É preciso ter pelo menos 16 anos para comprar na loja")


async def _serpro_token(client: httpx.AsyncClient) -> str:
    if _token["value"] and _token["expires"] > time.time() + 60:
        return _token["value"]
    basic = base64.b64encode(f"{settings.serpro_consumer_key}:{settings.serpro_consumer_secret}".encode()).decode()
    r = await client.post(settings.serpro_token_url, data={"grant_type": "client_credentials"},
                          headers={"Authorization": f"Basic {basic}", "Content-Type": "application/x-www-form-urlencoded"})
    r.raise_for_status()
    body = r.json()
    _token["value"] = body["access_token"]
    _token["expires"] = time.time() + int(body.get("expires_in", 3000))
    return _token["value"]


def _pick(data: dict, *keys: str):
    for k in keys:
        if k in data and data[k] not in (None, ""):
            return data[k]
    return None


async def _serpro_lookup(cpf: str, birth: date) -> dict:
    url = settings.serpro_cpf_url.format(cpf=cpf, nascimento=birth.strftime("%d%m%Y"))
    async with httpx.AsyncClient(timeout=15) as client:
        token = await _serpro_token(client)
        r = await client.get(url, headers={"Authorization": f"Bearer {token}", "Accept": "application/json"})
        if r.status_code == 401:  # token vencido: renova uma vez
            _token["value"] = None
            token = await _serpro_token(client)
            r = await client.get(url, headers={"Authorization": f"Bearer {token}", "Accept": "application/json"})
    if r.status_code in (400, 404, 422):
        raise HTTPException(status.HTTP_400_BAD_REQUEST,
                            "Não encontramos este CPF com esta data de nascimento na Receita Federal. Confira os dados.")
    if r.status_code >= 400:
        log.error("Serpro respondeu %s: %s", r.status_code, r.text[:300])
        raise RuntimeError(f"Serpro {r.status_code}")
    return r.json()


async def verify(cpf: str, birth: date, name: str) -> str:
    """Valida o CPF e devolve como ele foi verificado: "receita" (Serpro) ou "digitos"."""
    cpf = digits(cpf)
    if not is_valid(cpf):
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "CPF inválido. Confira os números.")
    check_age(birth)
    if not settings.serpro_enabled:
        return "digitos"
    try:
        data = await _serpro_lookup(cpf, birth)
    except HTTPException:
        raise
    except Exception:
        log.exception("Falha ao consultar o CPF no Serpro")
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE,
                            "Não foi possível confirmar o CPF na Receita agora. Tente de novo em alguns minutos.")

    situacao = data.get("situacao") if isinstance(data.get("situacao"), dict) else {}
    codigo = str(_pick(situacao, "codigo") or _pick(data, "codigoSituacao") or "").strip()
    descricao = str(_pick(situacao, "descricao") or _pick(data, "SituacaoCadastral", "situacaoCadastral") or "").strip()
    regular = codigo == "0" or descricao.lower().startswith("regular")
    if not regular:
        raise HTTPException(status.HTTP_400_BAD_REQUEST,
                            f"Este CPF não está regular na Receita Federal ({descricao or 'situação ' + codigo}). "
                            "Regularize em gov.br e tente de novo.")

    nascimento = str(_pick(data, "nascimento", "dataNascimento", "DataNascimento") or "")
    if nascimento:
        d = digits(nascimento)
        expected = {birth.strftime("%d%m%Y"), birth.strftime("%Y%m%d")}
        if d and d not in expected:
            raise HTTPException(status.HTTP_400_BAD_REQUEST, "A data de nascimento não confere com a do CPF.")

    official = str(_pick(data, "nome", "Nome") or "")
    social = str(_pick(data, "nomeSocial", "NomeSocial") or "")
    if official and not (name_matches(name, official) or (social and name_matches(name, social))):
        raise HTTPException(status.HTTP_400_BAD_REQUEST,
                            "O nome da conta não confere com o titular do CPF. Use seu nome como está no documento.")
    return "receita"
