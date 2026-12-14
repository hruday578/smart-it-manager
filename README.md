# Smart IT Asset & Subscription Management System

An internal tool that replaces spreadsheets for tracking a company's **employees, IT assets, software subscriptions and recurring technology costs**. Built for the PayAssured Full Stack Internship Assignment.

> Built by: Hrudayananda · Contact: Hrudayreddy310@gmail.com

## Screenshots
| Dashboard | IT asset list |
|---|---|
| ![Dashboard](screenshots/Dashboard-1.png) | ![Asset list](screenshots/IT_asset-1.png) |

| IT asset detail | Subscription list |
|---|---|
| ![Asset detail](screenshots/Asset_detail-1.png) | ![Subscription list](screenshots/Subcriptions-1.png) |

| Subscription detail |
|---|
| ![Subscription detail](screenshots/Subcription_details-1.png) |
**Dashboard charts**

![Dashboard charts 1](screenshots/Dashboard-2.png)
![Dashboard charts 2](screenshots/Dashboard-3.png)
## Features implemented

**Employees** - create, list, edit; filter by department and status; search; unique Employee ID and email; only *Active* employees can receive assets; view the assets assigned to an employee.

**IT assets** - create (status defaults to *Available*), list, detail, edit; assign / unassign (status changes automatically); filter by category, status and employee; sort by purchase price or date; search by name, asset ID or serial number; warranty warnings.

**Subscriptions** - create, list, detail, edit; renew (calendar-based next renewal date); change status, cost, license usage, renewal date; auto-renewal flag; license utilization with low-utilization (< 50%) highlighting.

**Expense logic** - monthly and annual equivalent cost, license utilization, estimated unused-license cost. Cancelled and Expired subscriptions are excluded from totals.

**Dashboard** - all 12 required summary cards, 5 charts (expenses by category, expenses by provider, asset status, asset category, license utilization), upcoming renewals and warranty-expiry tables. Every value is calculated from the database on each request.

**Quality** - consistent JSON errors, validation on both frontend and backend, loading / error / empty states, success messages, responsive layout, automated API smoke test.

Bonus features: automated API testing (`tests/smoke_test.py`), Swagger/OpenAPI docs (`/docs`).

## Technology stack

| Layer | Technology |
|---|---|
| Frontend | React, Vite, React Router, Tailwind CSS, Recharts |
| Backend | Python, FastAPI, SQLAlchemy 2, Pydantic 2, psycopg 3 |
| Database | PostgreSQL |

## Project structure

```
smart-it-manager/
├── backend/
│   ├── app/
│   │   ├── main.py            # app start-up, CORS, error handlers
│   │   ├── config.py          # reads .env
│   │   ├── database.py        # DB engine + session
│   │   ├── models.py          # tables as Python classes (SQLAlchemy)
│   │   ├── schemas.py         # input validation + response shapes (Pydantic)
│   │   ├── common.py          # small shared helpers
│   │   ├── routers/           # employees.py, assets.py, subscriptions.py, dashboard.py
│   │   └── services/
│   │       ├── calculations.py  # ALL business maths (pure functions)
│   │       └── time_utils.py    # "today" in IST
│   ├── requirements.txt
│   └── requirements-dev.txt
├── frontend/
│   ├── src/
│   │   ├── api.js             # every call to the backend
│   │   ├── pages/             # Dashboard, Assets, Subscriptions, Employees pages
│   │   └── components/        # forms, layout, UI building blocks
│   └── package.json
├── db/
│   ├── schema.sql             # tables, constraints, indexes
│   └── seed.sql               # sample data
├── screenshots/
├── tests/smoke_test.py
├── .env.example
├── .gitignore
└── README.md
```

## Prerequisites

- Python 3.10 or newer
- Node.js 18 or newer (includes npm)
- PostgreSQL 14 or newer (including the `psql` command)
- Git

## Installation

### 1. Clone the repository

```bash
git clone <your-repository-url>
cd smart-it-manager
```

### 2. Create the database and load the sample data

```bash
psql -U postgres -h localhost -c "CREATE DATABASE it_asset_manager;"
psql -U postgres -h localhost -d it_asset_manager -f db/schema.sql
psql -U postgres -h localhost -d it_asset_manager -f db/seed.sql
```

If your PostgreSQL does not run on the default port 5432, add `-p <port>` to each command.

`schema.sql` drops and recreates the three tables, so running it again resets the database. `seed.sql` loads 6 employees, 10 assets and 9 subscriptions and can be re-run at any time (it clears the tables first). All sample dates are relative to today in IST, so the dashboard always shows upcoming renewals and warranty expiries.

### 3. Backend

```bash
cd backend
python -m venv venv
venv\Scripts\activate            # Windows
# source venv/bin/activate       # macOS / Linux
pip install -r requirements.txt
```

Create the environment file (see the next section), then start the API:

```bash
uvicorn app.main:app --reload --port 8000
```

- API: http://localhost:8000
- Interactive API docs (Swagger): http://localhost:8000/docs

### 4. Frontend

In a second terminal:

```bash
cd frontend
npm install
npm run dev
```

Open http://localhost:5173.

## Environment variables

Copy `.env.example` to `backend/.env` and edit it. Real `.env` files are git-ignored.

| Variable | Used by | Meaning | Default |
|---|---|---|---|
| `DATABASE_URL` | backend | SQLAlchemy URL, `postgresql+psycopg://USER:PASSWORD@HOST:PORT/DATABASE` | none (required) |
| `CORS_ORIGINS` | backend | Comma-separated frontend addresses allowed to call the API | `http://localhost:5173,http://localhost:3000` |
| `APP_TIMEZONE` | backend | Timezone for all date calculations | `Asia/Kolkata` |
| `VITE_API_URL` | frontend | Backend address (only needed if it is not `http://localhost:8000`; put it in `frontend/.env`) | `http://localhost:8000` |

## API documentation

All endpoints return JSON. Full interactive documentation: `/docs`.

**Errors** always use one format, for every status code:

```json
{ "error": { "status": 422, "message": "Used licenses cannot exceed the number of purchased licenses",
             "details": [ { "field": null, "message": "..." } ] } }
```

| Status | Meaning |
|---|---|
| 200 / 201 | Success / created |
| 404 | Resource id does not exist |
| 409 | Business-rule conflict (duplicate ID or email, asset already assigned, inactive employee, renewing a cancelled subscription...) |
| 422 | Validation error (bad or missing field, rule violated) |
| 500 | Unexpected server error (details are logged, not exposed) |

List endpoints return `{ "count": n, "items": [...] }`.

### Employees

| Method | Endpoint | Description |
|---|---|---|
| POST | `/employees` | Create an employee |
| GET | `/employees` | List. Query: `department`, `status`, `search`, `sort_by`, `order` |
| GET | `/employees/{id}` | Details including assigned assets |
| PATCH | `/employees/{id}` | Update any subset of fields |

### IT assets

| Method | Endpoint | Description |
|---|---|---|
| POST | `/assets` | Create (status = Available; optional `assigned_employee_id` assigns immediately) |
| GET | `/assets` | List. Query: `status`, `category`, `assigned_employee_id`, `search` (name, asset ID, serial), `sort_by` (`purchase_price`, `purchase_date`, `asset_code`, `asset_name`, `warranty_expiry_date`), `order` |
| GET | `/assets/{id}` | Details |
| PATCH | `/assets/{id}` | Update details, notes or status |
| POST | `/assets/{id}/assign` | Body `{ "employee_id": <employees.id> }` |
| POST | `/assets/{id}/unassign` | Unassign |

Example: `GET /assets?status=Available&category=Laptop&sort_by=purchase_price&order=desc`

### Subscriptions

| Method | Endpoint | Description |
|---|---|---|
| POST | `/subscriptions` | Create |
| GET | `/subscriptions` | List. Query: `status`, `billing_cycle`, `category`, `search`, `low_utilization`, `renewing_within_days`, `sort_by`, `order` |
| GET | `/subscriptions/{id}` | Details with calculated fields |
| PATCH | `/subscriptions/{id}` | Update any subset of fields |
| POST | `/subscriptions/{id}/renew` | Move the renewal date forward by one billing cycle |

Example: `GET /subscriptions?status=Active&billing_cycle=Monthly`

Every subscription response includes calculated fields: `monthly_equivalent_cost`, `annual_equivalent_cost`, `unused_licenses`, `license_utilization_percent`, `estimated_unused_license_cost`, `low_utilization`, `days_until_renewal`.

### Dashboard

| Method | Endpoint | Description |
|---|---|---|
| GET | `/dashboard/summary` | The 12 summary cards plus asset distribution by status and category |
| GET | `/dashboard/expenses` | Monthly/annual totals, breakdown by category and provider, license utilization per subscription |
| GET | `/dashboard/upcoming-renewals` | Renewals and warranty expiries in the next `days` (default 30) |

## Business logic

All calculations live in `backend/app/services/calculations.py` as plain functions with no database or web code.

- **Money** is stored as `NUMERIC(12,2)` and calculated with Python `Decimal`, never `float`. Sums are added unrounded and rounded once at the end (half-up, 2 places), so totals are exact. Values are converted to JSON numbers only when sent to the browser.
- **Monthly equivalent** = cost / 1, 3, 6 or 12 for Monthly, Quarterly, Half-Yearly, Yearly.
- **Annual equivalent** = cost x 12, 4, 2 or 1.
- **License utilization %** = used / total x 100. Highlighted when below 50%.
- **Estimated unused-license cost (monthly)** = monthly equivalent x (unused / total). This is an estimated allocation, not actual savings.
- **Renewal** uses calendar months (`relativedelta`), not a fixed number of days: 15 Jan + 1 month = 15 Feb, 31 Jan + 1 month = 28 Feb. Only Active subscriptions can be renewed.
- **Expenses** only include Active subscriptions. Cancelled and Expired ones are excluded everywhere.
- **Dates** - every "today" (renewal window, warranty window, days remaining) is today in **IST**.
- **30-day windows** are inclusive: from today up to and including today + 30 days. Warranty windows exclude Retired assets.

### Assignment rules (enforced in the backend, not only the UI)

- Only **Available** assets can be assigned; Assigned, Under Maintenance and Retired are rejected (409).
- Only **Active** employees can receive assets (409 otherwise).
- An asset cannot have two employees. The asset row is locked (`SELECT ... FOR UPDATE`) while assigning, so two simultaneous requests cannot double-assign it.
- Assigning sets the status to *Assigned*; unassigning sets it to *Available*.
- Changing an assigned asset's status to Under Maintenance, Retired or Available also unassigns it. Setting *Assigned* through `PATCH` is refused; use `/assign`.

## Database design

Three tables, as specified (`db/schema.sql`). Design decisions:

- Business IDs (`employee_id`, `asset_code`) are unique columns, separate from the numeric primary key, so the primary key never changes.
- Business rules are also **CHECK constraints** in the database (price > 0, warranty >= purchase date, used licenses <= total licenses, renewal >= start date, allowed statuses/categories/cycles). Bad data is rejected even if the application has a bug.
- One extra invariant: `asset_status = 'Assigned'` if and only if `assigned_employee_id` is not null.
- `assets.assigned_employee_id` is a foreign key with `ON DELETE RESTRICT`, so an employee who holds assets cannot be deleted.
- Indexes exist on the frequently filtered columns (status, category, department, assigned employee, serial number, renewal date, warranty date).
- No extra tables were added.

## Tests

`tests/smoke_test.py` calls the real API in-process against the real database and checks validation, assignment rules, renewal dates, calculations and dashboard numbers.

```bash
cd backend
pip install -r requirements-dev.txt
python ../tests/smoke_test.py
```

It expects a freshly seeded database and creates extra rows, so run `db/seed.sql` first and again afterwards to reset the sample data.

## Known limitations

- No authentication or roles (listed as bonus).
- No assignment or renewal history; only the current state is stored.
- Deactivating an employee does not unassign their assets automatically; they stay assigned until unassigned manually (the form warns about this).
- Repeated renewals of a month-end date can drift (31 Jan -> 28 Feb -> 28 Mar), because each renewal adds one month to the current renewal date.
- "Total IT Assets" and "Total purchase value" include Retired assets.
- Serial numbers are indexed but not unique.
- No email reminders, CSV export or Docker setup.
