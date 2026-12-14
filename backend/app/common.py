"""Small helpers shared by the routers."""
from typing import Optional, Type

from fastapi import HTTPException
from fastapi.exceptions import RequestValidationError
from pydantic import BaseModel, ValidationError
from sqlalchemy.orm import Session


def get_or_404(db: Session, model, obj_id: int, label: str):
    """Fetch a row by id, or raise a clean 404."""
    obj = db.get(model, obj_id)
    if obj is None:
        raise HTTPException(status_code=404, detail=f"{label} with id {obj_id} not found")
    return obj


def require_changes(updates: dict) -> None:
    if not updates:
        raise HTTPException(status_code=422, detail="No fields provided to update")


def revalidate(schema: Type[BaseModel], obj, updates: dict) -> None:
    """For PATCH: merge the saved record with the changes and run the CREATE rules again.
    This catches cross-field mistakes, e.g. changing only the warranty date to before the purchase date."""
    current = {name: getattr(obj, name) for name in schema.model_fields if hasattr(obj, name)}
    try:
        schema(**{**current, **updates})
    except ValidationError as exc:
        raise RequestValidationError(exc.errors())


def like_pattern(text: Optional[str]) -> Optional[str]:
    """Turn user search text into a safe ILIKE pattern."""
    if not text or not text.strip():
        return None
    cleaned = text.strip().replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
    return f"%{cleaned}%"
