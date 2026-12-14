"""Employee endpoints: POST/GET /employees, GET/PATCH /employees/{id}."""
from typing import Literal, Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session, selectinload

from app.common import get_or_404, like_pattern, require_changes
from app.database import get_db
from app.models import Employee
from app.schemas import (
    EmployeeCreate, EmployeeDetailOut, EmployeeList, EmployeeOut, EmployeeUpdate, EmploymentStatus,
)

router = APIRouter(prefix="/employees", tags=["Employees"])


def _check_unique(db: Session, employee_id: Optional[str], email: Optional[str], exclude_id: Optional[int] = None):
    """Employee ID and email must be unique. We check first to give a friendly 409 message."""
    if employee_id is not None:
        q = select(Employee.id).where(Employee.employee_id == employee_id)
        if exclude_id:
            q = q.where(Employee.id != exclude_id)
        if db.scalars(q).first() is not None:
            raise HTTPException(409, f"Employee ID '{employee_id}' already exists")
    if email is not None:
        q = select(Employee.id).where(func.lower(Employee.email) == email.lower())
        if exclude_id:
            q = q.where(Employee.id != exclude_id)
        if db.scalars(q).first() is not None:
            raise HTTPException(409, f"Email '{email}' is already used by another employee")


@router.post("", response_model=EmployeeOut, status_code=201)
def create_employee(payload: EmployeeCreate, db: Session = Depends(get_db)):
    _check_unique(db, payload.employee_id, payload.email)
    employee = Employee(**payload.model_dump())
    db.add(employee)
    db.commit()
    db.refresh(employee)
    return employee


@router.get("", response_model=EmployeeList)
def list_employees(
    department: Optional[str] = Query(None, description="Filter by department"),
    status: Optional[EmploymentStatus] = Query(None, description="Active or Inactive"),
    search: Optional[str] = Query(None, description="Search name, email or employee ID"),
    sort_by: Literal["employee_name", "employee_id", "department", "created_at"] = "employee_name",
    order: Literal["asc", "desc"] = "asc",
    db: Session = Depends(get_db),
):
    stmt = select(Employee).options(selectinload(Employee.assets))
    if department:
        stmt = stmt.where(func.lower(Employee.department) == department.strip().lower())
    if status:
        stmt = stmt.where(Employee.employment_status == status)
    pattern = like_pattern(search)
    if pattern:
        stmt = stmt.where(or_(
            Employee.employee_name.ilike(pattern, escape="\\"),
            Employee.email.ilike(pattern, escape="\\"),
            Employee.employee_id.ilike(pattern, escape="\\"),
        ))
    column = getattr(Employee, sort_by)
    stmt = stmt.order_by(column.desc() if order == "desc" else column.asc(), Employee.id)
    employees = db.scalars(stmt).all()
    return {"count": len(employees), "items": employees}


@router.get("/{employee_pk}", response_model=EmployeeDetailOut)
def get_employee(employee_pk: int, db: Session = Depends(get_db)):
    return get_or_404(db, Employee, employee_pk, "Employee")


@router.patch("/{employee_pk}", response_model=EmployeeOut)
def update_employee(employee_pk: int, payload: EmployeeUpdate, db: Session = Depends(get_db)):
    employee = get_or_404(db, Employee, employee_pk, "Employee")
    updates = payload.model_dump(exclude_unset=True)
    require_changes(updates)
    _check_unique(db, updates.get("employee_id"), updates.get("email"), exclude_id=employee.id)
    for field, value in updates.items():
        setattr(employee, field, value)
    db.commit()
    db.refresh(employee)
    return employee
