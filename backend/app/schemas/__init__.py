from typing import Literal

from pydantic import BaseModel, EmailStr, Field, field_validator


# ---------- Auth / usuários ----------
class RegisterIn(BaseModel):
    name: str = Field(min_length=2, max_length=80)
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)
    phone: str | None = Field(default=None, max_length=20)

    @field_validator("password")
    @classmethod
    def strong_password(cls, v: str) -> str:
        if not any(c.isdigit() for c in v) or not any(c.isalpha() for c in v):
            raise ValueError("A senha precisa ter letras e números")
        return v


class LoginIn(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=128)


class ProfileUpdateIn(BaseModel):
    name: str | None = Field(default=None, min_length=2, max_length=80)
    phone: str | None = Field(default=None, max_length=20)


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
    variant: str | None = None
    quantity: int = Field(ge=1, le=20)


class OrderIn(BaseModel):
    items: list[OrderItemIn] = Field(min_length=1, max_length=50)
    address: AddressIn
    shipping_method: Literal["standard", "express"] = "standard"
    coupon_code: str | None = None
    redeem_points: int = Field(default=0, ge=0)
    payment_method: Literal["pix", "credit_card"] = "pix"  # boleto não é aceito
    gift_message: str | None = Field(default=None, max_length=300)


class QuoteIn(BaseModel):
    items: list[OrderItemIn] = Field(min_length=1, max_length=50)
    shipping_method: Literal["standard", "express"] = "standard"
    coupon_code: str | None = None
    redeem_points: int = Field(default=0, ge=0)


class OrderStatusIn(BaseModel):
    status: Literal[
        "pedido_recebido",
        "pagamento_aprovado",
        "preparando",
        "enviado",
        "saiu_para_entrega",
        "entregue",
    ]


# ---------- Admin ----------
class ProductIn(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    slug: str = Field(pattern=r"^[a-z0-9-]+$")
    description: str = Field(max_length=4000)
    category_slug: str
    price_cents: int = Field(gt=0)
    promo_price_cents: int | None = Field(default=None, gt=0)
    images: list[str] = Field(default_factory=list)
    variants: list[str] = Field(default_factory=list)
    stock: int = Field(ge=0)
    featured: bool = False
    active: bool = True


class ProductPatch(BaseModel):
    name: str | None = None
    description: str | None = None
    price_cents: int | None = Field(default=None, gt=0)
    promo_price_cents: int | None = None
    images: list[str] | None = None
    variants: list[str] | None = None
    stock: int | None = Field(default=None, ge=0)
    featured: bool | None = None
    active: bool | None = None


class CouponIn(BaseModel):
    code: str = Field(pattern=r"^[A-Z0-9]{3,20}$")
    percent_off: int = Field(ge=1, le=90)
    min_subtotal_cents: int = Field(default=0, ge=0)
    max_uses: int | None = Field(default=None, ge=1)
    expires_at: str | None = None  # ISO 8601
    active: bool = True
