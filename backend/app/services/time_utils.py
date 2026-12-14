"""Date helpers. "Today" always means today in IST, not the server's clock timezone."""
from datetime import date, datetime
from zoneinfo import ZoneInfo

from app.config import APP_TIMEZONE

IST = ZoneInfo(APP_TIMEZONE)


def today_ist() -> date:
    return datetime.now(IST).date()
