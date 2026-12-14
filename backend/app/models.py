"""Database tables as Python classes. One class = one table, one attribute = one column.
These match db/schema.sql."""
from datetime import date, datetime
from decimal import Decimal
from typing import Optional

from sqlalchemy import Boolean, Date, DateTime, ForeignKey, Integer, Numeric, String, Text, func
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base


class Employee(Base):
    __tablename__ = "employees"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    employee_id: Mapped[str] = mapped_column(String(30), unique=True)
    employee_name: Mapped[str] = mapped_column(String(100))
    email: Mapped[str] = mapped_column(String(150), unique=True)
    department: Mapped[str] = mapped_column(String(80))
    employment_status: Mapped[str] = mapped_column(String(10), default="Active")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now()
    )

    # All assets currently assigned to this employee
    assets: Mapped[list["Asset"]] = relationship(back_populates="assigned_employee")

    @property
    def assigned_assets(self) -> list["Asset"]:
        return self.assets

    @property
    def assigned_assets_count(self) -> int:
        return len(self.assets)


class Asset(Base):
    __tablename__ = "assets"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    asset_code: Mapped[str] = mapped_column(String(30), unique=True)
    asset_name: Mapped[str] = mapped_column(String(150))
    asset_category: Mapped[str] = mapped_column(String(30))
    brand: Mapped[str] = mapped_column(String(80))
    model: Mapped[str] = mapped_column(String(100))
    serial_number: Mapped[str] = mapped_column(String(100))
    purchase_date: Mapped[date] = mapped_column(Date)
    purchase_price: Mapped[Decimal] = mapped_column(Numeric(12, 2))  # Decimal, never float
    warranty_expiry_date: Mapped[date] = mapped_column(Date)
    asset_status: Mapped[str] = mapped_column(String(20), default="Available")
    assigned_employee_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("employees.id", ondelete="RESTRICT"), nullable=True
    )
    notes: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now()
    )

    assigned_employee: Mapped[Optional[Employee]] = relationship(back_populates="assets")


class Subscription(Base):
    __tablename__ = "subscriptions"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    subscription_name: Mapped[str] = mapped_column(String(150))
    service_provider: Mapped[str] = mapped_column(String(100))
    subscription_category: Mapped[str] = mapped_column(String(30))
    subscription_cost: Mapped[Decimal] = mapped_column(Numeric(12, 2))  # cost per billing cycle (INR)
    billing_cycle: Mapped[str] = mapped_column(String(15))
    subscription_start_date: Mapped[date] = mapped_column(Date)
    next_renewal_date: Mapped[date] = mapped_column(Date)
    total_licenses: Mapped[int] = mapped_column(Integer)
    used_licenses: Mapped[int] = mapped_column(Integer, default=0)
    subscription_status: Mapped[str] = mapped_column(String(15), default="Active")
    auto_renewal: Mapped[bool] = mapped_column(Boolean, default=True)
    notes: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now()
    )
