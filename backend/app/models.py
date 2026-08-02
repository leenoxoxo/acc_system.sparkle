from datetime import datetime
from typing import Any

from sqlalchemy import Column, DateTime, Float, ForeignKey, Integer, String, Text
from sqlalchemy.orm import relationship

from .database import Base


class PurchaseBatch(Base):
    __tablename__ = "purchases"
    __table_args__ = {"extend_existing": True}

    id = Column(Integer, primary_key=True, index=True)
    purchase_number = Column(Integer, nullable=False, unique=True)
    purchase_date = Column(DateTime, default=datetime.utcnow, nullable=False)
    material_name = Column(String(255), nullable=False)
    original_quantity = Column(Float, nullable=False)
    remaining_quantity = Column(Float, nullable=False)
    purchase_price = Column(Float, nullable=False)
    unit_cost = Column(Float, nullable=False)
    notes = Column(Text, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)

    order_items = relationship("OrderItem", back_populates="purchase_batch")


class Order(Base):
    __tablename__ = "orders"
    __table_args__ = {"extend_existing": True}

    id = Column(Integer, primary_key=True, index=True)
    order_number = Column(Integer, nullable=False, unique=True)
    order_name = Column(String(255), nullable=False)
    customer_name = Column(String(255), nullable=True)
    order_date = Column(DateTime, default=datetime.utcnow, nullable=False)
    amount_received = Column(Float, nullable=False)
    total_material_cost = Column(Float, nullable=False, default=0.0)
    profit = Column(Float, nullable=False, default=0.0)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)

    items = relationship("OrderItem", back_populates="order", cascade="all, delete-orphan")


class OrderItem(Base):
    __tablename__ = "order_items"
    __table_args__ = {"extend_existing": True}

    id = Column(Integer, primary_key=True, index=True)
    order_id = Column(Integer, ForeignKey("orders.id"), nullable=False)
    purchase_id = Column(Integer, ForeignKey("purchases.id"), nullable=False)
    material_name = Column(String(255), nullable=False)
    quantity_used = Column(Float, nullable=False)
    purchase_price = Column(Float, nullable=False)
    unit_cost = Column(Float, nullable=False)
    material_cost = Column(Float, nullable=False)
    remaining_quantity_before_use = Column(Float, nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)

    order = relationship("Order", back_populates="items")
    purchase_batch = relationship("PurchaseBatch", back_populates="order_items")
