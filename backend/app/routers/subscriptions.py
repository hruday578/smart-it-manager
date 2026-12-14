"""Subscription endpoints, including renew."""
from typing import Literal, Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from app.common import get_or_404, like_pattern, require_changes, revalidate
from app.database import get_db
from app.models import Subscription
from app.schemas import (
    BillingCycle, SubscriptionCategory, SubscriptionCreate, SubscriptionList, SubscriptionOut,
    SubscriptionStatus, SubscriptionUpdate,
)
from app.services import calculations
from app.services.time_utils import today_ist
from datetime import timedelta

router = APIRouter(prefix="/subscriptions", tags=["Subscriptions"])


@router.post("", response_model=SubscriptionOut, status_code=201)
def create_subscription(payload: SubscriptionCreate, db: Session = Depends(get_db)):
    subscription = Subscription(**payload.model_dump())
    db.add(subscription)
    db.commit()
    db.refresh(subscription)
    return subscription


@router.get("", response_model=SubscriptionList)
def list_subscriptions(
    status: Optional[SubscriptionStatus] = Query(None),
    billing_cycle: Optional[BillingCycle] = Query(None),
    category: Optional[SubscriptionCategory] = Query(None),
    search: Optional[str] = Query(None, description="Search subscription name or provider"),
    low_utilization: Optional[bool] = Query(None, description="true = utilization below 50%"),
    renewing_within_days: Optional[int] = Query(None, ge=0, le=365, description="Active subscriptions renewing in N days"),
    sort_by: Literal[
        "next_renewal_date", "subscription_cost", "subscription_name", "service_provider", "created_at"
    ] = "next_renewal_date",
    order: Literal["asc", "desc"] = "asc",
    db: Session = Depends(get_db),
):
    stmt = select(Subscription)
    if status:
        stmt = stmt.where(Subscription.subscription_status == status)
    if billing_cycle:
        stmt = stmt.where(Subscription.billing_cycle == billing_cycle)
    if category:
        stmt = stmt.where(Subscription.subscription_category == category)
    pattern = like_pattern(search)
    if pattern:
        stmt = stmt.where(or_(
            Subscription.subscription_name.ilike(pattern, escape="\\"),
            Subscription.service_provider.ilike(pattern, escape="\\"),
        ))
    if low_utilization is True:
        stmt = stmt.where(Subscription.used_licenses * 100 < calculations.LOW_UTILIZATION_THRESHOLD_PERCENT * Subscription.total_licenses)
    elif low_utilization is False:
        stmt = stmt.where(Subscription.used_licenses * 100 >= calculations.LOW_UTILIZATION_THRESHOLD_PERCENT * Subscription.total_licenses)
    if renewing_within_days is not None:
        today = today_ist()
        stmt = stmt.where(
            Subscription.subscription_status == "Active",
            Subscription.next_renewal_date >= today,
            Subscription.next_renewal_date <= today + timedelta(days=renewing_within_days),
        )
    column = getattr(Subscription, sort_by)
    stmt = stmt.order_by(column.desc() if order == "desc" else column.asc(), Subscription.id)
    subscriptions = db.scalars(stmt).all()
    return {"count": len(subscriptions), "items": subscriptions}


@router.get("/{subscription_pk}", response_model=SubscriptionOut)
def get_subscription(subscription_pk: int, db: Session = Depends(get_db)):
    return get_or_404(db, Subscription, subscription_pk, "Subscription")


@router.patch("/{subscription_pk}", response_model=SubscriptionOut)
def update_subscription(subscription_pk: int, payload: SubscriptionUpdate, db: Session = Depends(get_db)):
    subscription = get_or_404(db, Subscription, subscription_pk, "Subscription")
    updates = payload.model_dump(exclude_unset=True)
    require_changes(updates)
    # Re-run create rules on (saved values + changes), e.g. used licenses <= total licenses
    revalidate(SubscriptionCreate, subscription, updates)
    for field, value in updates.items():
        setattr(subscription, field, value)
    db.commit()
    db.refresh(subscription)
    return subscription


@router.post("/{subscription_pk}/renew", response_model=SubscriptionOut)
def renew_subscription(subscription_pk: int, db: Session = Depends(get_db)):
    """Move the renewal date forward by one billing cycle (calendar-based)."""
    subscription = db.scalars(
        select(Subscription).where(Subscription.id == subscription_pk).with_for_update()
    ).first()
    if subscription is None:
        raise HTTPException(404, f"Subscription with id {subscription_pk} not found")
    if subscription.subscription_status != "Active":
        raise HTTPException(409, f"Only Active subscriptions can be renewed (this one is {subscription.subscription_status}).")

    subscription.next_renewal_date = calculations.next_renewal_date(
        subscription.next_renewal_date, subscription.billing_cycle
    )
    db.commit()
    db.refresh(subscription)
    return subscription
