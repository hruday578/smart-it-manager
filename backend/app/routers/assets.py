"""IT asset endpoints, including assign / unassign."""
from typing import Literal, Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import or_, select
from sqlalchemy.orm import Session, joinedload

from app.common import get_or_404, like_pattern, require_changes, revalidate
from app.database import get_db
from app.models import Asset, Employee
from app.schemas import (
    AssetCategory, AssetCreate, AssetList, AssetOut, AssetStatus, AssetUpdate, AssignRequest,
)

router = APIRouter(prefix="/assets", tags=["IT Assets"])


def _check_code_unique(db: Session, asset_code: str, exclude_id: Optional[int] = None):
    q = select(Asset.id).where(Asset.asset_code == asset_code)
    if exclude_id:
        q = q.where(Asset.id != exclude_id)
    if db.scalars(q).first() is not None:
        raise HTTPException(409, f"Asset ID '{asset_code}' already exists")


def _get_asset_locked(db: Session, asset_pk: int) -> Asset:
    """Fetch an asset and LOCK its row until we commit. Two people clicking "assign" on the
    same asset at the same moment are handled one after the other, so double assignment can't happen."""
    asset = db.scalars(select(Asset).where(Asset.id == asset_pk).with_for_update()).first()
    if asset is None:
        raise HTTPException(404, f"Asset with id {asset_pk} not found")
    return asset


def _ensure_employee_can_receive_assets(employee: Employee):
    if employee.employment_status != "Active":
        raise HTTPException(409, f"{employee.employee_name} is inactive. Only active employees can receive assets.")


@router.post("", response_model=AssetOut, status_code=201)
def create_asset(payload: AssetCreate, db: Session = Depends(get_db)):
    _check_code_unique(db, payload.asset_code)
    data = payload.model_dump()
    employee_pk = data.pop("assigned_employee_id")

    asset = Asset(**data, asset_status="Available")  # new assets are Available by default
    if employee_pk is not None:
        employee = get_or_404(db, Employee, employee_pk, "Employee")
        _ensure_employee_can_receive_assets(employee)
        asset.assigned_employee_id = employee.id
        asset.asset_status = "Assigned"

    db.add(asset)
    db.commit()
    db.refresh(asset)
    return asset


@router.get("", response_model=AssetList)
def list_assets(
    status: Optional[AssetStatus] = Query(None, description="Filter by status"),
    category: Optional[AssetCategory] = Query(None, description="Filter by category"),
    assigned_employee_id: Optional[int] = Query(None, description="Filter by employee (employees.id)"),
    search: Optional[str] = Query(None, description="Search asset name, asset ID or serial number"),
    sort_by: Literal[
        "asset_code", "asset_name", "purchase_price", "purchase_date", "warranty_expiry_date", "created_at"
    ] = "asset_code",
    order: Literal["asc", "desc"] = "asc",
    db: Session = Depends(get_db),
):
    stmt = select(Asset).options(joinedload(Asset.assigned_employee))
    if status:
        stmt = stmt.where(Asset.asset_status == status)
    if category:
        stmt = stmt.where(Asset.asset_category == category)
    if assigned_employee_id:
        stmt = stmt.where(Asset.assigned_employee_id == assigned_employee_id)
    pattern = like_pattern(search)
    if pattern:
        stmt = stmt.where(or_(
            Asset.asset_name.ilike(pattern, escape="\\"),
            Asset.asset_code.ilike(pattern, escape="\\"),
            Asset.serial_number.ilike(pattern, escape="\\"),
        ))
    column = getattr(Asset, sort_by)
    stmt = stmt.order_by(column.desc() if order == "desc" else column.asc(), Asset.id)
    assets = db.scalars(stmt).unique().all()
    return {"count": len(assets), "items": assets}


@router.get("/{asset_pk}", response_model=AssetOut)
def get_asset(asset_pk: int, db: Session = Depends(get_db)):
    return get_or_404(db, Asset, asset_pk, "Asset")


@router.patch("/{asset_pk}", response_model=AssetOut)
def update_asset(asset_pk: int, payload: AssetUpdate, db: Session = Depends(get_db)):
    asset = _get_asset_locked(db, asset_pk)
    updates = payload.model_dump(exclude_unset=True)
    require_changes(updates)

    # Re-run the create rules on (saved values + changes): price > 0, warranty >= purchase date
    revalidate(AssetCreate, asset, updates)
    if "asset_code" in updates:
        _check_code_unique(db, updates["asset_code"], exclude_id=asset.id)

    new_status = updates.get("asset_status")
    if new_status == "Assigned" and asset.asset_status != "Assigned":
        raise HTTPException(409, "To assign an asset, use POST /assets/{id}/assign with an active employee.")
    if new_status and new_status != "Assigned" and asset.assigned_employee_id is not None:
        # Moving an assigned asset to Maintenance/Retired/Available also frees it from the employee.
        asset.assigned_employee_id = None

    for field, value in updates.items():
        setattr(asset, field, value)
    db.commit()
    db.refresh(asset)
    return asset


@router.post("/{asset_pk}/assign", response_model=AssetOut)
def assign_asset(asset_pk: int, payload: AssignRequest, db: Session = Depends(get_db)):
    asset = _get_asset_locked(db, asset_pk)
    employee = get_or_404(db, Employee, payload.employee_id, "Employee")

    if asset.asset_status == "Assigned":
        holder = asset.assigned_employee.employee_name if asset.assigned_employee else "another employee"
        raise HTTPException(409, f"Asset {asset.asset_code} is already assigned to {holder}. Unassign it first.")
    if asset.asset_status in ("Under Maintenance", "Retired"):
        raise HTTPException(409, f"Asset {asset.asset_code} is {asset.asset_status} and cannot be assigned.")
    _ensure_employee_can_receive_assets(employee)

    asset.assigned_employee_id = employee.id
    asset.asset_status = "Assigned"
    db.commit()
    db.refresh(asset)
    return asset


@router.post("/{asset_pk}/unassign", response_model=AssetOut)
def unassign_asset(asset_pk: int, db: Session = Depends(get_db)):
    asset = _get_asset_locked(db, asset_pk)
    if asset.asset_status != "Assigned" or asset.assigned_employee_id is None:
        raise HTTPException(409, f"Asset {asset.asset_code} is not currently assigned to anyone.")
    asset.assigned_employee_id = None
    asset.asset_status = "Available"
    db.commit()
    db.refresh(asset)
    return asset
