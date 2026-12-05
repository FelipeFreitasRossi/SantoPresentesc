from datetime import date
from typing import Literal

from pydantic import BaseModel, EmailStr, Field, field_validator


# ---------- Auth / usuários ----------
def _cpf_field(v: str) -> str:
    d = "".join(c for c in v if c.isdigit())
    if len(d) != 11:
        raise ValueError("CPF deve ter 11 números")
    return d


class RegisterIn(BaseModel):
    name: str = Field(min_length=2, max_length=80)
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)
    phone: str | None = Field(default=None, max_length=20)
    cpf: str = Field(max_length=20)
    birth_date: date

    @field_validator("cpf")
    @classmethod
    def clean_cpf(cls, v: str) -> str:
        return _cpf_field(v)

    @field_validator("password")
    @classmethod
    def strong_password(cls, v: str) -> str:
        if not any(c.isdigit() for c in v) or not any(c.isalpha() for c in v):
            raise ValueError("A senha precisa ter letras e números")
        return v


class CpfIn(BaseModel):
    """Para contas antigas, criadas antes de o CPF ser obrigatório."""
    cpf: str = Field(max_length=20)
    birth_date: date
    name: str | None = Field(default=None, min_length=2, max_length=80)  # nome completo como no documento

    @field_validator("cpf")
    @classmethod
    def clean_cpf(cls, v: str) -> str:
        return _cpf_field(v)


class CardPayIn(BaseModel):
    """O app nunca envia o número do cartão: só o token gerado direto no Mercado Pago."""
    token: str = Field(min_length=8, max_length=200)
    payment_method_id: str = Field(min_length=2, max_length=40)
    issuer_id: str | None = Field(default=None, max_length=40)
    installments: int = Field(ge=1, le=12)
    cardholder_cpf: str | None = Field(default=None, max_length=20)


class LoginIn(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=128)


class ProfileUpdateIn(BaseModel):
    name: str | None = Field(default=None, min_length=2, max_length=80)
    phone: str | None = Field(default=None, max_length=20)


class PushSettingsIn(BaseModel):
    """Ativa/desativa as notificações de pedido neste celular."""
    enabled: bool
    token: str | None = Field(default=None, max_length=200)  # ExponentPushToken[...]
    platform: Literal["ios", "android"] | None = None

    @field_validator("token")
    @classmethod
    def expo_token(cls, v: str | None) -> str | None:
        if v and not (v.startswith("ExponentPushToken[") or v.startswith("ExpoPushToken[")):
            raise ValueError("Token de notificação inválido")
        return v


class ChangePasswordIn(BaseModel):
    current_password: str
    new_password: str = Field(min_length=8, max_length=128)


# ---------- Pedidos ----------
class AddressIn(BaseModel):
    cep: str = Field(pattern=r"^\d{5}-?\d{3}$")
    street: str = Field(min_length=2, max_length=120)
    number: str = Field(min_length=1, max_length=20)
    complement: str | None = Field(default=None, max_length=60)
    district: str = Field(min_length=2, max_length=80)
    city: str = Field(min_length=2, max_length=80)
    state: str = Field(min_length=2, max_length=2)


class OrderItemIn(BaseModel):
    product_id: str
    variant: str | None = None  # tamanho (P, M, G…)
    quantity: int = Field(ge=1, le=20)
    reward: bool = False  # True = peça resgatada com pontos do Santo Club


class OrderIn(BaseModel):
    items: list[OrderItemIn] = Field(min_length=1, max_length=50)
    address: AddressIn
    shipping_service: str = Field(min_length=1, max_length=40)  # id retornado em /shipping/options
    coupon_code: str | None = None
    payment_method: Literal["pix", "credit_card"] = "pix"  # boleto não é aceito
    gift_message: str | None = Field(default=None, max_length=300)


class QuoteIn(BaseModel):
    items: list[OrderItemIn] = Field(min_length=1, max_length=50)
    cep: str | None = Field(default=None, pattern=r"^\d{5}-?\d{3}$")
    shipping_service: str | None = None
    coupon_code: str | None = None


class ShippingOptionsIn(BaseModel):
    cep: str = Field(pattern=r"^\d{5}-?\d{3}$")
    items: list[OrderItemIn] = Field(min_length=1, max_length=50)


class OrderStatusIn(BaseModel):
    status: Literal[
        "pedido_recebido",
        "pagamento_aprovado",
        "preparando",
        "enviado",
        "saiu_para_entrega",
        "entregue",
    ]
    tracking_code: str | None = Field(default=None, max_length=60)


# ---------- Recuperação de senha ----------
class ForgotPasswordIn(BaseModel):
    email: EmailStr


class ResetPasswordIn(BaseModel):
    email: EmailStr
    code: str = Field(pattern=r"^\d{6}$")
    new_password: str = Field(min_length=8, max_length=128)

    @field_validator("new_password")
    @classmethod
    def strong_password(cls, v: str) -> str:
        if not any(c.isdigit() for c in v) or not any(c.isalpha() for c in v):
            raise ValueError("A senha precisa ter letras e números")
        return v


# ---------- Admin ----------
class SizeStock(BaseModel):
    size: str = Field(min_length=1, max_length=8)
    stock: int = Field(ge=0, le=100000)


class ProductIn(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    slug: str = Field(pattern=r"^[a-z0-9-]+$", max_length=120)
    description: str = Field(default="", max_length=4000)
    category_slug: str
    price_cents: int = Field(gt=0)
    promo_price_cents: int | None = Field(default=None, gt=0)
    images: list[str] = Field(default_factory=list, max_length=10)
    sizes: list[SizeStock] = Field(default_factory=list, max_length=12)
    stock: int = Field(default=0, ge=0)  # usado só quando o produto não tem tamanhos
    weight_g: int = Field(default=300, ge=10, le=30000)
    points_price: int | None = Field(default=None, ge=1, le=10_000_000)  # resgate no Santo Club
    featured: bool = False
    active: bool = True


class ProductPatch(BaseModel):
    name: str | None = Field(default=None, min_length=2, max_length=120)
    description: str | None = Field(default=None, max_length=4000)
    category_slug: str | None = None
    price_cents: int | None = Field(default=None, gt=0)
    promo_price_cents: int | None = None
    images: list[str] | None = Field(default=None, max_length=10)
    sizes: list[SizeStock] | None = Field(default=None, max_length=12)
    stock: int | None = Field(default=None, ge=0)
    weight_g: int | None = Field(default=None, ge=10, le=30000)
    points_price: int | None = Field(default=None, ge=1, le=10_000_000)
    featured: bool | None = None
    active: bool | None = None


class CategoryIn(BaseModel):
    slug: str = Field(pattern=r"^[a-z0-9-]+$", max_length=60)
    name: str = Field(min_length=2, max_length=60)
    tagline: str | None = Field(default=None, max_length=120)
    image: str | None = None
    order: int = 0


class CategoryPatch(BaseModel):
    name: str | None = Field(default=None, min_length=2, max_length=60)
    tagline: str | None = Field(default=None, max_length=120)
    image: str | None = None
    order: int | None = None


class PointsAdjustIn(BaseModel):
    points: int = Field(ge=-1_000_000, le=1_000_000)  # positivo credita, negativo debita
    reason: str = Field(min_length=3, max_length=120)

    @field_validator("points")
    @classmethod
    def not_zero(cls, v: int) -> int:
        if v == 0:
            raise ValueError("Informe uma quantidade diferente de zero")
        return v


class CouponIn(BaseModel):
    code: str = Field(pattern=r"^[A-Z0-9]{3,20}$")
    percent_off: int = Field(ge=1, le=90)
    min_subtotal_cents: int = Field(default=0, ge=0)
    max_uses: int | None = Field(default=None, ge=1)
    expires_at: str | None = None  # ISO 8601 (AAAA-MM-DD)
    active: bool = True


class CouponPatch(BaseModel):
    active: bool | None = None
    max_uses: int | None = Field(default=None, ge=1)
    expires_at: str | None = None
