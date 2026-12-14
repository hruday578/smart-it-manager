"""Entry point. Run with:  uvicorn app.main:app --reload --port 8000
Interactive API docs (try every endpoint in the browser):  http://localhost:8000/docs"""
import logging

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy import text
from sqlalchemy.exc import IntegrityError
from starlette.exceptions import HTTPException as StarletteHTTPException

from app.config import CORS_ORIGINS
from app.database import engine
from app.routers import assets, dashboard, employees, subscriptions

logger = logging.getLogger("uvicorn.error")

app = FastAPI(
    title="Smart IT Asset & Subscription Management API",
    description="Internal tool to track employees, IT assets, software subscriptions and recurring costs.",
    version="1.0.0",
)

# CORS: lets the React frontend (a different port) call this API from the browser.
app.add_middleware(
    CORSMiddleware,
    allow_origins=CORS_ORIGINS,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(employees.router)
app.include_router(assets.router)
app.include_router(subscriptions.router)
app.include_router(dashboard.router)


# ---------- consistent error format ----------
# Every error looks like:
# {"error": {"status": 409, "message": "...", "details": [{"field": "email", "message": "..."}]}}

def error_response(status: int, message: str, details=None) -> JSONResponse:
    return JSONResponse(status_code=status, content={"error": {"status": status, "message": message, "details": details or []}})


@app.exception_handler(StarletteHTTPException)
async def http_error_handler(request: Request, exc: StarletteHTTPException):
    return error_response(exc.status_code, str(exc.detail))


@app.exception_handler(RequestValidationError)
async def validation_error_handler(request: Request, exc: RequestValidationError):
    details = []
    for err in exc.errors():
        field = ".".join(str(part) for part in err.get("loc", ()) if part not in ("body", "query", "path"))
        message = str(err.get("msg", "Invalid value")).removeprefix("Value error, ")
        details.append({"field": field or None, "message": message})
    summary = details[0]["message"] if len(details) == 1 else "Validation failed. Please check the highlighted fields."
    return error_response(422, summary, details)


CONSTRAINT_MESSAGES = {
    "employees_employee_id_key": "Employee ID already exists",
    "employees_email_key": "Email is already used by another employee",
    "assets_asset_code_key": "Asset ID already exists",
}


@app.exception_handler(IntegrityError)
async def integrity_error_handler(request: Request, exc: IntegrityError):
    """Safety net: if the database itself rejects a row, return a clean 409."""
    constraint = getattr(getattr(exc.orig, "diag", None), "constraint_name", None)
    return error_response(409, CONSTRAINT_MESSAGES.get(constraint, "This change conflicts with existing data"))


@app.exception_handler(Exception)
async def unexpected_error_handler(request: Request, exc: Exception):
    logger.exception("Unhandled error")
    return error_response(500, "Something went wrong on the server. Please try again.")


# ---------- health ----------
@app.get("/", tags=["Health"])
def root():
    return {"name": app.title, "status": "running", "docs": "/docs"}


@app.get("/health", tags=["Health"])
def health():
    with engine.connect() as conn:
        conn.execute(text("SELECT 1"))
    return {"status": "ok", "database": "connected"}
