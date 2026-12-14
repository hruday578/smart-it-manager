"""ALL business math lives here, in plain functions with no database or web code.
That makes it easy to read, explain and test.

Money is always Decimal (never float) so there are no rounding surprises.
"""
from datetime import date
from decimal import ROUND_HALF_UP, Decimal

from dateutil.relativedelta import relativedelta

# How many months one billing cycle covers
BILLING_CYCLE_MONTHS = {
    "Monthly": 1,
    "Quarterly": 3,
    "Half-Yearly": 6,
    "Yearly": 12,
}

LOW_UTILIZATION_THRESHOLD_PERCENT = 50
TWO_PLACES = Decimal("0.01")


def money(value: Decimal) -> Decimal:
    """Round to 2 decimal places (paise), rounding half up."""
    return Decimal(value).quantize(TWO_PLACES, rounding=ROUND_HALF_UP)


def monthly_equivalent_raw(cost: Decimal, billing_cycle: str) -> Decimal:
    """Monthly cost WITHOUT rounding. Used when summing, so totals stay exact.
    Quarterly 30000 -> 30000 / 3 = 10000."""
    return Decimal(cost) / BILLING_CYCLE_MONTHS[billing_cycle]


def monthly_equivalent(cost: Decimal, billing_cycle: str) -> Decimal:
    return money(monthly_equivalent_raw(cost, billing_cycle))


def annual_equivalent(cost: Decimal, billing_cycle: str) -> Decimal:
    """Monthly x12, Quarterly x4, Half-Yearly x2, Yearly x1  (12 // months)."""
    return money(Decimal(cost) * (12 // BILLING_CYCLE_MONTHS[billing_cycle]))


def unused_licenses(total: int, used: int) -> int:
    return total - used


def license_utilization_percent(total: int, used: int) -> Decimal:
    """(used / total) x 100.  Example: 12 of 20 -> 60.00"""
    return money(Decimal(used) * 100 / Decimal(total))


def is_low_utilization(total: int, used: int) -> bool:
    """True when utilization is below 50%. Integer maths: used/total < 50/100."""
    return used * 100 < LOW_UTILIZATION_THRESHOLD_PERCENT * total


def unused_license_cost_raw(cost: Decimal, billing_cycle: str, total: int, used: int) -> Decimal:
    """Monthly equivalent x (unused / total), without rounding. An ESTIMATE only."""
    unused = unused_licenses(total, used)
    return monthly_equivalent_raw(cost, billing_cycle) * unused / Decimal(total)


def unused_license_cost(cost: Decimal, billing_cycle: str, total: int, used: int) -> Decimal:
    return money(unused_license_cost_raw(cost, billing_cycle, total, used))


def next_renewal_date(current: date, billing_cycle: str) -> date:
    """Calendar-based: 15 Jan + 1 month = 15 Feb (not "+30 days").
    relativedelta handles month lengths, e.g. 31 Jan + 1 month = 28/29 Feb."""
    return current + relativedelta(months=BILLING_CYCLE_MONTHS[billing_cycle])
