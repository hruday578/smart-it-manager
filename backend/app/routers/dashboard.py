"""Dashboard endpoints. Every number is calculated from the database on each request."""
from collections import defaultdict
from datetime import timedelta
from decimal import Decimal

from fastapi import APIRouter, Depends, Query
from sqlalchemy import func, select
from sqlalchemy.orm import Session, joinedload

from app.database import get_db
from app.models import Asset, Subscription
from app.services import calculations
from app.services.calculations import money
from app.services.time_utils import today_ist

router = APIRouter(prefix="/dashboard", tags=["Dashboard"])

WINDOW_DAYS = 30


def _active_subscriptions(db: Session):
    """Cancelled and Expired subscriptions are excluded from all recurring-expense maths."""
    return db.scalars(select(Subscription).where(Subscription.subscription_status == "Active")).all()


def _group_counts(db: Session, column):
    rows = db.execute(select(column, func.count()).group_by(column).order_by(column)).all()
    return [{"label": label, "count": count} for label, count in rows]


@router.get("/summary")
def dashboard_summary(db: Session = Depends(get_db)):
    today = today_ist()
    window_end = today + timedelta(days=WINDOW_DAYS)

    # ----- assets -----
    status_counts = {label: count for label, count in
                     db.execute(select(Asset.asset_status, func.count()).group_by(Asset.asset_status)).all()}
    total_assets = sum(status_counts.values())
    total_purchase_value = db.scalar(select(func.coalesce(func.sum(Asset.purchase_price), 0)))
    warranty_expiring = db.scalar(
        select(func.count()).select_from(Asset).where(
            Asset.asset_status != "Retired",
            Asset.warranty_expiry_date >= today,
            Asset.warranty_expiry_date <= window_end,
        )
    )

    # ----- subscriptions (Active only) -----
    subscriptions = _active_subscriptions(db)
    monthly_total = Decimal(0)
    annual_total = Decimal(0)
    unused_licenses_total = 0
    unused_cost_total = Decimal(0)
    renewing_soon = 0
    for sub in subscriptions:
        monthly_total += calculations.monthly_equivalent_raw(sub.subscription_cost, sub.billing_cycle)
        annual_total += Decimal(sub.subscription_cost) * (12 // calculations.BILLING_CYCLE_MONTHS[sub.billing_cycle])
        unused_licenses_total += calculations.unused_licenses(sub.total_licenses, sub.used_licenses)
        unused_cost_total += calculations.unused_license_cost_raw(
            sub.subscription_cost, sub.billing_cycle, sub.total_licenses, sub.used_licenses
        )
        if today <= sub.next_renewal_date <= window_end:
            renewing_soon += 1

    return {
        "as_of_date": today,
        "currency": "INR",
        "total_assets": total_assets,
        "assigned_assets": status_counts.get("Assigned", 0),
        "available_assets": status_counts.get("Available", 0),
        "assets_under_maintenance": status_counts.get("Under Maintenance", 0),
        "retired_assets": status_counts.get("Retired", 0),
        "total_asset_purchase_value": money(Decimal(total_purchase_value)),
        "active_subscriptions": len(subscriptions),
        "estimated_monthly_subscription_expenses": money(monthly_total),
        "estimated_annual_subscription_expenses": money(annual_total),
        "subscriptions_renewing_within_30_days": renewing_soon,
        "assets_warranty_expiring_within_30_days": warranty_expiring,
        "total_unused_licenses": unused_licenses_total,
        "estimated_monthly_unused_license_cost": money(unused_cost_total),
        # chart data
        "assets_by_category": _group_counts(db, Asset.asset_category),
        "assets_by_status": _group_counts(db, Asset.asset_status),
    }


@router.get("/expenses")
def dashboard_expenses(db: Session = Depends(get_db)):
    """Expense breakdowns for charts (Active subscriptions only)."""
    subscriptions = _active_subscriptions(db)

    by_category = defaultdict(lambda: {"monthly": Decimal(0), "annual": Decimal(0), "count": 0})
    by_provider = defaultdict(lambda: {"monthly": Decimal(0), "annual": Decimal(0), "count": 0})
    utilization = []
    monthly_total = Decimal(0)
    annual_total = Decimal(0)

    for sub in subscriptions:
        monthly = calculations.monthly_equivalent_raw(sub.subscription_cost, sub.billing_cycle)
        annual = Decimal(sub.subscription_cost) * (12 // calculations.BILLING_CYCLE_MONTHS[sub.billing_cycle])
        monthly_total += monthly
        annual_total += annual
        for bucket, key in ((by_category, sub.subscription_category), (by_provider, sub.service_provider)):
            bucket[key]["monthly"] += monthly
            bucket[key]["annual"] += annual
            bucket[key]["count"] += 1
        utilization.append({
            "id": sub.id,
            "subscription_name": sub.subscription_name,
            "service_provider": sub.service_provider,
            "total_licenses": sub.total_licenses,
            "used_licenses": sub.used_licenses,
            "unused_licenses": calculations.unused_licenses(sub.total_licenses, sub.used_licenses),
            "utilization_percent": calculations.license_utilization_percent(sub.total_licenses, sub.used_licenses),
            "low_utilization": calculations.is_low_utilization(sub.total_licenses, sub.used_licenses),
            "estimated_unused_license_cost": calculations.unused_license_cost(
                sub.subscription_cost, sub.billing_cycle, sub.total_licenses, sub.used_licenses
            ),
        })

    def to_list(bucket, name):
        rows = [{name: key, "monthly_cost": money(v["monthly"]), "annual_cost": money(v["annual"]),
                 "subscriptions": v["count"]} for key, v in bucket.items()]
        return sorted(rows, key=lambda r: r["monthly_cost"], reverse=True)

    return {
        "currency": "INR",
        "monthly_total": money(monthly_total),
        "annual_total": money(annual_total),
        "by_category": to_list(by_category, "category"),
        "by_provider": to_list(by_provider, "provider"),
        "license_utilization": sorted(utilization, key=lambda r: r["utilization_percent"]),
    }


@router.get("/upcoming-renewals")
def upcoming_renewals(days: int = Query(WINDOW_DAYS, ge=1, le=365), db: Session = Depends(get_db)):
    """Active subscriptions renewing, and non-retired assets whose warranty ends, within the next N days (IST)."""
    today = today_ist()
    window_end = today + timedelta(days=days)

    subs = db.scalars(
        select(Subscription)
        .where(Subscription.subscription_status == "Active",
               Subscription.next_renewal_date >= today,
               Subscription.next_renewal_date <= window_end)
        .order_by(Subscription.next_renewal_date, Subscription.id)
    ).all()

    assets = db.scalars(
        select(Asset)
        .options(joinedload(Asset.assigned_employee))
        .where(Asset.asset_status != "Retired",
               Asset.warranty_expiry_date >= today,
               Asset.warranty_expiry_date <= window_end)
        .order_by(Asset.warranty_expiry_date, Asset.id)
    ).unique().all()

    return {
        "as_of_date": today,
        "window_days": days,
        "upcoming_renewals": [{
            "id": s.id,
            "subscription_name": s.subscription_name,
            "service_provider": s.service_provider,
            "subscription_cost": s.subscription_cost,
            "billing_cycle": s.billing_cycle,
            "monthly_equivalent_cost": calculations.monthly_equivalent(s.subscription_cost, s.billing_cycle),
            "next_renewal_date": s.next_renewal_date,
            "days_remaining": (s.next_renewal_date - today).days,
            "auto_renewal": s.auto_renewal,
        } for s in subs],
        "warranty_expiries": [{
            "id": a.id,
            "asset_code": a.asset_code,
            "asset_name": a.asset_name,
            "asset_category": a.asset_category,
            "asset_status": a.asset_status,
            "assigned_employee_name": a.assigned_employee.employee_name if a.assigned_employee else None,
            "warranty_expiry_date": a.warranty_expiry_date,
            "days_remaining": (a.warranty_expiry_date - today).days,
        } for a in assets],
    }
