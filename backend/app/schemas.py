from datetime import datetime
from typing import List

from pydantic import BaseModel, ConfigDict


class PurchaseBatchCreate(BaseModel):
    purchase_number: int
    purchase_date: datetime | None = None
    material_name: str
    original_quantity: float
    purchase_price: float
    notes: str | None = None


class PurchaseBatchUpdate(BaseModel):
    purchase_date: datetime | None = None
    material_name: str | None = None
    original_quantity: float | None = None
    purchase_price: float | None = None
    notes: str | None = None


class PurchaseBatchOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    purchase_number: int
    purchase_date: datetime
    material_name: str
    original_quantity: float
    remaining_quantity: float
    purchase_price: float
    unit_cost: float
    notes: str | None = None
    created_at: datetime


class OrderItemCreate(BaseModel):
    purchase_id: int
    material_name: str
    quantity_used: float
    purchase_price: float
    unit_cost: float
    material_cost: float
    remaining_quantity_before_use: float


class OrderCreate(BaseModel):
    order_number: int
    order_name: str
    customer_name: str | None = None
    order_date: datetime | None = None
    amount_received: float
    items: List[OrderItemCreate]


class OrderItemOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    purchase_id: int
    material_name: str
    quantity_used: float
    purchase_price: float
    unit_cost: float
    material_cost: float
    remaining_quantity_before_use: float


class OrderOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    order_number: int
    order_name: str
    customer_name: str | None = None
    order_date: datetime
    amount_received: float
    total_material_cost: float
    profit: float
    items: List[OrderItemOut]
    created_at: datetime


class DashboardOut(BaseModel):
    total_orders: int
    total_revenue: float
    total_material_cost: float
    total_profit: float
    monthly_revenue: List[dict]
    monthly_profit: List[dict]
    monthly_material_cost: List[dict]
