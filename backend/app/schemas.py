"""Pydantic schemas = the "bouncer". They check incoming data BEFORE our code runs,
and they define the JSON shape we send back."""
from datetime import date, datetime
from decimal import Decimal
from typing import Annotated, ClassVar, Literal, Optional

from pydantic import (
    BaseModel,
    ConfigDict,
    EmailStr,
    Field,
    PlainSerializer,
    StringConstraints,
    computed_field,
    field_validator,
    model_validator,
)

from app.services import calculations
from app.services.time_utils import today_ist

# ---------- reusable building blocks ----------

# Money: stored/calculated as Decimal, sent to the frontend as a normal JSON number.
Money = Annotated[Decimal, PlainSerializer(lambda v: float(v), return_type=float, when_used="json")]

# Price/cost input: must be > 0, max 2 decimal places.
PositiveMoney = Annotated[Decimal, Field(gt=0, max_digits=12, decimal_places=2)]


def Str(max_length: int):
    """A required text field: spaces trimmed, cannot be empty, has a max length."""
    return Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=max_length)]


EmploymentStatus = Literal["Active", "Inactive"]
AssetCategory = Literal[
    "Laptop", "Desktop", "Mobile Phone", "Monitor", "Networking Equipment", "Accessories", "Other"
]
AssetStatus = Literal["Available", "Assigned", "Under Maintenance", "Retired"]
SubscriptionCategory = Literal[
    "Productivity Software", "Cloud Infrastructure", "Artificial Intelligence",
    "Developer Tools", "Security", "Domain and Hosting", "Communication", "Other",
]
BillingCycle = Literal["Monthly", "Quarterly", "Half-Yearly", "Yearly"]
SubscriptionStatus = Literal["Active", "Expired", "Cancelled"]


class PatchModel(BaseModel):
    """Base for PATCH bodies: unknown fields are rejected and required fields can't be set to null."""
    model_config = ConfigDict(extra="forbid")
    NULLABLE_FIELDS: ClassVar[set] = set()

    @model_validator(mode="after")
    def reject_nulls(self):
        for name in self.model_fields_set:
            if getattr(self, name) is None and name not in self.NULLABLE_FIELDS:
                raise ValueError(f"{name} cannot be empty")
        return self


# ---------- employees ----------

class EmployeeCreate(BaseModel):
    employee_id: Str(30)
    employee_name: Str(100)
    email: EmailStr
    department: Str(80)
    employment_status: EmploymentStatus = "Active"

    @field_validator("email")
    @classmethod
    def lowercase_email(cls, v: str) -> str:
        return v.lower()


class EmployeeUpdate(PatchModel):
    employee_id: Optional[Str(30)] = None
    employee_name: Optional[Str(100)] = None
    email: Optional[EmailStr] = None
    department: Optional[Str(80)] = None
    employment_status: Optional[EmploymentStatus] = None

    @field_validator("email")
    @classmethod
    def lowercase_email(cls, v):
        return v.lower() if v else v


class AssetBrief(BaseModel):
    """Small asset summary, used inside employee details."""
    model_config = ConfigDict(from_attributes=True)
    id: int
    asset_code: str
    asset_name: str
    asset_category: str
    asset_status: str


class EmployeeOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    employee_id: str
    employee_name: str
    email: str
    department: str
    employment_status: str
    assigned_assets_count: int = 0
    created_at: datetime
    updated_at: datetime


class EmployeeDetailOut(EmployeeOut):
    assigned_assets: list[AssetBrief] = []


class EmployeeList(BaseModel):
    count: int
    items: list[EmployeeOut]


# ---------- assets ----------

class AssetCreate(BaseModel):
    asset_code: Str(30)
    asset_name: Str(150)
    asset_category: AssetCategory
    brand: Str(80)
    model: Str(100)
    serial_number: Str(100)
    purchase_date: date
    purchase_price: PositiveMoney
    warranty_expiry_date: date
    notes: Optional[str] = None
    # Optional: assign to an active employee right away (status becomes "Assigned").
    assigned_employee_id: Optional[int] = Field(default=None, gt=0)

    @model_validator(mode="after")
    def warranty_not_before_purchase(self):
        if self.warranty_expiry_date < self.purchase_date:
            raise ValueError("Warranty expiry date cannot be earlier than the purchase date")
        return self


class AssetUpdate(PatchModel):
    NULLABLE_FIELDS: ClassVar[set] = {"notes"}

    asset_code: Optional[Str(30)] = None
    asset_name: Optional[Str(150)] = None
    asset_category: Optional[AssetCategory] = None
    brand: Optional[Str(80)] = None
    model: Optional[Str(100)] = None
    serial_number: Optional[Str(100)] = None
    purchase_date: Optional[date] = None
    purchase_price: Optional[PositiveMoney] = None
    warranty_expiry_date: Optional[date] = None
    asset_status: Optional[AssetStatus] = None
    notes: Optional[str] = None


class AssignRequest(BaseModel):
    employee_id: int = Field(gt=0, description="The employee's database id (employees.id)")


class EmployeeBrief(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    employee_id: str
    employee_name: str
    employment_status: str


class AssetOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    asset_code: str
    asset_name: str
    asset_category: str
    brand: str
    model: str
    serial_number: str
    purchase_date: date
    purchase_price: Money
    warranty_expiry_date: date
    asset_status: str
    assigned_employee_id: Optional[int] = None
    assigned_employee: Optional[EmployeeBrief] = None
    notes: Optional[str] = None
    created_at: datetime
    updated_at: datetime


class AssetList(BaseModel):
    count: int
    items: list[AssetOut]


# ---------- subscriptions ----------

class SubscriptionCreate(BaseModel):
    subscription_name: Str(150)
    service_provider: Str(100)
    subscription_category: SubscriptionCategory
    subscription_cost: PositiveMoney
    billing_cycle: BillingCycle
    subscription_start_date: date
    next_renewal_date: date
    total_licenses: int = Field(gt=0)
    used_licenses: int = Field(default=0, ge=0)
    subscription_status: SubscriptionStatus = "Active"
    auto_renewal: bool = True
    notes: Optional[str] = None

    @model_validator(mode="after")
    def cross_field_rules(self):
        if self.used_licenses > self.total_licenses:
            raise ValueError("Used licenses cannot exceed the number of purchased licenses")
        if self.next_renewal_date < self.subscription_start_date:
            raise ValueError("Next renewal date cannot be earlier than the subscription start date")
        return self


class SubscriptionUpdate(PatchModel):
    NULLABLE_FIELDS: ClassVar[set] = {"notes"}

    subscription_name: Optional[Str(150)] = None
    service_provider: Optional[Str(100)] = None
    subscription_category: Optional[SubscriptionCategory] = None
    subscription_cost: Optional[PositiveMoney] = None
    billing_cycle: Optional[BillingCycle] = None
    subscription_start_date: Optional[date] = None
    next_renewal_date: Optional[date] = None
    total_licenses: Optional[int] = Field(default=None, gt=0)
    used_licenses: Optional[int] = Field(default=None, ge=0)
    subscription_status: Optional[SubscriptionStatus] = None
    auto_renewal: Optional[bool] = None
    notes: Optional[str] = None


class SubscriptionOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    subscription_name: str
    service_provider: str
    subscription_category: str
    subscription_cost: Money
    billing_cycle: str
    subscription_start_date: date
    next_renewal_date: date
    total_licenses: int
    used_licenses: int
    subscription_status: str
    auto_renewal: bool
    notes: Optional[str] = None
    created_at: datetime
    updated_at: datetime

    # Calculated fields: the maths itself lives in services/calculations.py
    @computed_field
    @property
    def monthly_equivalent_cost(self) -> Money:
        return calculations.monthly_equivalent(self.subscription_cost, self.billing_cycle)

    @computed_field
    @property
    def annual_equivalent_cost(self) -> Money:
        return calculations.annual_equivalent(self.subscription_cost, self.billing_cycle)

    @computed_field
    @property
    def unused_licenses(self) -> int:
        return calculations.unused_licenses(self.total_licenses, self.used_licenses)

    @computed_field
    @property
    def license_utilization_percent(self) -> Money:
        return calculations.license_utilization_percent(self.total_licenses, self.used_licenses)

    @computed_field
    @property
    def estimated_unused_license_cost(self) -> Money:
        return calculations.unused_license_cost(
            self.subscription_cost, self.billing_cycle, self.total_licenses, self.used_licenses
        )

    @computed_field
    @property
    def low_utilization(self) -> bool:
        """Highlight flag: only meaningful for Active subscriptions."""
        return self.subscription_status == "Active" and calculations.is_low_utilization(
            self.total_licenses, self.used_licenses
        )

    @computed_field
    @property
    def days_until_renewal(self) -> int:
        return (self.next_renewal_date - today_ist()).days


class SubscriptionList(BaseModel):
    count: int
    items: list[SubscriptionOut]
