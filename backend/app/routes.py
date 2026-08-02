import logging
from collections import defaultdict
from datetime import datetime
from typing import Any, cast

from fastapi import APIRouter, Depends, HTTPException, Response
from sqlalchemy.orm import Session

from .database import get_db
from .excel_export import build_excel_bytes
from .models import Order, OrderItem, PurchaseBatch
from .schemas import (
    DashboardOut,
    OrderCreate,
    OrderOut,
    PurchaseBatchCreate,
    PurchaseBatchOut,
    PurchaseBatchUpdate,
)

router = APIRouter()
logger = logging.getLogger("accounting_system")


def _find_purchase_batch(db: Session, purchase_id: int | None, material_name: str | None) -> PurchaseBatch | None:
    if purchase_id is not None:
        purchase = db.query(PurchaseBatch).filter(PurchaseBatch.id == purchase_id).first()
        if purchase:
            return purchase

    if material_name:
        return (
            db.query(PurchaseBatch)
            .filter(PurchaseBatch.material_name == material_name)
            .order_by(PurchaseBatch.id.desc())
            .first()
        )

    return None


@router.get("/health")
def health_check():
    return {"status": "ok"}


@router.get("/dashboard", response_model=DashboardOut)
def get_dashboard(db: Session = Depends(get_db)):
    orders = db.query(Order).all()
    purchases = db.query(PurchaseBatch).all()

    total_orders = len(orders)
    total_revenue = sum(order.amount_received for order in orders)
    total_material_cost = sum(order.total_material_cost for order in orders)
    total_profit = sum(order.profit for order in orders)

    monthly_revenue: list[dict[str, float | str]] = []
    monthly_profit: list[dict[str, float | str]] = []
    monthly_material_cost: list[dict[str, float | str]] = []
    monthly_map_revenue: defaultdict[str, float] = defaultdict(float)
    monthly_map_profit: defaultdict[str, float] = defaultdict(float)
    monthly_map_cost: defaultdict[str, float] = defaultdict(float)

    for order in orders:
        month = order.order_date.strftime("%Y-%m")
        monthly_map_revenue[month] += float(order.amount_received)
        monthly_map_profit[month] += float(order.profit)
        monthly_map_cost[month] += float(order.total_material_cost)

    for month in sorted(monthly_map_revenue):
        monthly_revenue.append({"month": month, "value": round(monthly_map_revenue[month], 2)})
        monthly_profit.append({"month": month, "value": round(monthly_map_profit[month], 2)})
        monthly_material_cost.append({"month": month, "value": round(monthly_map_cost[month], 2)})

    return {
        "total_orders": total_orders,
        "total_revenue": round(total_revenue, 2),
        "total_material_cost": round(total_material_cost, 2),
        "total_profit": round(total_profit, 2),
        "monthly_revenue": monthly_revenue,
        "monthly_profit": monthly_profit,
        "monthly_material_cost": monthly_material_cost,
    }


@router.get("/purchases", response_model=list[PurchaseBatchOut])
def list_purchases(db: Session = Depends(get_db)):
    return db.query(PurchaseBatch).order_by(PurchaseBatch.purchase_date.desc(), PurchaseBatch.id.desc()).all()


@router.post("/purchases", response_model=PurchaseBatchOut)
def create_purchase(payload: PurchaseBatchCreate, db: Session = Depends(get_db)):
    unit_cost = round(payload.purchase_price / payload.original_quantity, 4) if payload.original_quantity else 0.0
    purchase = PurchaseBatch(
        purchase_number=payload.purchase_number,
        purchase_date=payload.purchase_date or datetime.utcnow(),
        material_name=payload.material_name,
        original_quantity=payload.original_quantity,
        remaining_quantity=payload.original_quantity,
        purchase_price=payload.purchase_price,
        unit_cost=unit_cost,
        notes=payload.notes,
    )
    db.add(purchase)
    db.commit()
    db.refresh(purchase)
    return purchase


@router.put("/purchases/{purchase_id}", response_model=PurchaseBatchOut)
def update_purchase(purchase_id: int, payload: PurchaseBatchUpdate, db: Session = Depends(get_db)):
    purchase = db.query(PurchaseBatch).filter(PurchaseBatch.id == purchase_id).first()
    if not purchase:
        raise HTTPException(status_code=404, detail="Purchase not found")
    purchase_obj = cast(Any, purchase)
    if payload.purchase_date is not None:
        purchase_obj.purchase_date = payload.purchase_date
    if payload.material_name is not None:
        purchase_obj.material_name = payload.material_name
    if payload.original_quantity is not None:
        purchase_obj.original_quantity = payload.original_quantity
        purchase_obj.remaining_quantity = purchase_obj.remaining_quantity + (payload.original_quantity - purchase_obj.original_quantity)
    if payload.purchase_price is not None:
        purchase_obj.purchase_price = payload.purchase_price
        purchase_obj.unit_cost = round(payload.purchase_price / purchase_obj.original_quantity, 4) if purchase_obj.original_quantity else 0.0
    if payload.notes is not None:
        purchase_obj.notes = payload.notes
    db.commit()
    db.refresh(purchase)
    return purchase


@router.delete("/purchases/{purchase_id}")
def delete_purchase(purchase_id: int, db: Session = Depends(get_db)):
    purchase = db.query(PurchaseBatch).filter(PurchaseBatch.id == purchase_id).first()
    if not purchase:
        raise HTTPException(status_code=404, detail="Purchase not found")
    db.delete(purchase)
    db.commit()
    return {"message": "Deleted"}


@router.get("/orders", response_model=list[OrderOut])
def list_orders(db: Session = Depends(get_db)):
    return db.query(Order).order_by(Order.order_date.desc(), Order.id.desc()).all()


@router.post("/orders", response_model=OrderOut)
def create_order(payload: OrderCreate, db: Session = Depends(get_db)):
    with db.begin():
        order = Order(
            order_number=payload.order_number,
            order_name=payload.order_name,
            customer_name=payload.customer_name,
            order_date=payload.order_date or datetime.utcnow(),
            amount_received=payload.amount_received,
        )
        db.add(order)
        db.flush()

        total_cost = 0.0
        for item_payload in payload.items:
            purchase = _find_purchase_batch(db, item_payload.purchase_id, item_payload.material_name)
            if not purchase:
                logger.error("Order save failed: purchase batch not found for item %s", item_payload.material_name)
                raise HTTPException(status_code=404, detail="Purchase batch not found")
            purchase_obj = cast(Any, purchase)
            if item_payload.quantity_used > purchase_obj.remaining_quantity:
                error_detail = (
                    f"Not enough stock for {item_payload.material_name}. "
                    f"Available: {purchase_obj.remaining_quantity} Requested: {item_payload.quantity_used}"
                )
                logger.error("Order save failed: %s", error_detail)
                raise HTTPException(status_code=400, detail=error_detail)

            purchase_obj.remaining_quantity = purchase_obj.remaining_quantity - item_payload.quantity_used
            material_cost = round(item_payload.quantity_used * item_payload.unit_cost, 2)
            total_cost += material_cost
            order_item = OrderItem(
                order_id=order.id,
                purchase_id=purchase.id,
                material_name=item_payload.material_name,
                quantity_used=item_payload.quantity_used,
                purchase_price=item_payload.purchase_price,
                unit_cost=item_payload.unit_cost,
                material_cost=material_cost,
                remaining_quantity_before_use=purchase.remaining_quantity + item_payload.quantity_used,
            )
            db.add(order_item)

        order_obj = cast(Any, order)
        order_obj.total_material_cost = round(float(total_cost), 2)
        order_obj.profit = round(float(order.amount_received) - float(order_obj.total_material_cost), 2)
        db.flush()
        db.refresh(order)
        return order


@router.delete("/orders/{order_id}")
def delete_order(order_id: int, db: Session = Depends(get_db)):
    with db.begin():
        order = db.query(Order).filter(Order.id == order_id).first()
        if not order:
            raise HTTPException(status_code=404, detail="Order not found")

        for item in order.items:
            purchase = db.query(PurchaseBatch).filter(PurchaseBatch.id == item.purchase_id).first()
            if purchase:
                purchase.remaining_quantity = purchase.remaining_quantity + item.quantity_used

        db.delete(order)
        db.flush()
        return {"message": "Deleted"}


@router.put("/orders/{order_id}", response_model=OrderOut)
def update_order(order_id: int, payload: OrderCreate, db: Session = Depends(get_db)):
    with db.begin():
        order = db.query(Order).filter(Order.id == order_id).first()
        if not order:
            raise HTTPException(status_code=404, detail="Order not found")

        for item in order.items:
            purchase = db.query(PurchaseBatch).filter(PurchaseBatch.id == item.purchase_id).first()
            if purchase:
                purchase.remaining_quantity = purchase.remaining_quantity + item.quantity_used

        for existing_item in list(order.items):
            db.delete(existing_item)

        order.order_number = payload.order_number
        order.order_name = payload.order_name
        order.customer_name = payload.customer_name
        order.order_date = payload.order_date or datetime.utcnow()
        order.amount_received = payload.amount_received

        total_cost = 0.0
        for item_payload in payload.items:
            purchase = _find_purchase_batch(db, item_payload.purchase_id, item_payload.material_name)
            if not purchase:
                logger.error("Order update failed: purchase batch not found for item %s", item_payload.material_name)
                raise HTTPException(status_code=404, detail="Purchase batch not found")
            purchase_obj = cast(Any, purchase)
            if item_payload.quantity_used > purchase_obj.remaining_quantity:
                error_detail = (
                    f"Not enough stock for {item_payload.material_name}. "
                    f"Available: {purchase_obj.remaining_quantity} Requested: {item_payload.quantity_used}"
                )
                logger.error("Order update failed: %s", error_detail)
                raise HTTPException(status_code=400, detail=error_detail)

            purchase_obj.remaining_quantity = purchase_obj.remaining_quantity - item_payload.quantity_used
            material_cost = round(item_payload.quantity_used * item_payload.unit_cost, 2)
            total_cost += material_cost
            order_item = OrderItem(
                order_id=order.id,
                purchase_id=purchase.id,
                material_name=item_payload.material_name,
                quantity_used=item_payload.quantity_used,
                purchase_price=item_payload.purchase_price,
                unit_cost=item_payload.unit_cost,
                material_cost=material_cost,
                remaining_quantity_before_use=purchase.remaining_quantity + item_payload.quantity_used,
            )
            db.add(order_item)

        order.total_material_cost = round(float(total_cost), 2)
        order.profit = round(float(order.amount_received) - float(order.total_material_cost), 2)
        db.flush()
        db.refresh(order)
        return order


@router.get("/export")
def export_reports(db: Session = Depends(get_db)):
    orders = db.query(Order).order_by(Order.order_date.desc()).all()
    material_rows = []
    summary_rows = []
    for order in orders:
        for item in order.items:
            material_rows.append(
                {
                    "order_number": order.order_number,
                    "order_name": order.order_name,
                    "customer_name": order.customer_name or "",
                    "order_date": order.order_date,
                    "material": item.material_name,
                    "purchase_batch": item.purchase_id,
                    "original_quantity": item.purchase_batch.original_quantity,
                    "remaining_before_use": item.remaining_quantity_before_use,
                    "purchase_price": item.purchase_price,
                    "unit_cost": item.unit_cost,
                    "quantity_used": item.quantity_used,
                    "material_cost": item.material_cost,
                }
            )
        summary_rows.append(
            {
                "order_number": order.order_number,
                "order_name": order.order_name,
                "customer_name": order.customer_name or "",
                "order_date": order.order_date,
                "item_count": len(order.items),
                "total_material_cost": order.total_material_cost,
                "amount_received": order.amount_received,
                "profit": order.profit,
            }
        )

    excel_bytes = build_excel_bytes(material_rows, summary_rows)
    return Response(
        content=excel_bytes,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": "attachment; filename=materials-report.xlsx"},
    )
