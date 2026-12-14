"""API smoke test: runs the whole backend in-process against the REAL database.
Run from the backend folder (venv active):   python ..\\tests\\smoke_test.py
IMPORTANT: it expects a freshly seeded database and it creates extra rows,
so re-run db/seed.sql afterwards to reset the sample data."""
import pathlib
import sys

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent.parent / "backend"))
from fastapi.testclient import TestClient
from app.main import app
c = TestClient(app, raise_server_exceptions=False)
fails = []
def check(name, cond, extra=""):
    print(("PASS " if cond else "FAIL ") + name, extra if not cond else "")
    if not cond: fails.append(name)

# health + dashboard numbers (from seed)
check("health", c.get("/health").json()["database"] == "connected")
s = c.get("/dashboard/summary").json()
exp = dict(total_assets=10, assigned_assets=5, available_assets=3, assets_under_maintenance=1,
           total_asset_purchase_value=644200.0, active_subscriptions=7,
           estimated_monthly_subscription_expenses=51791.67, estimated_annual_subscription_expenses=621500.0,
           subscriptions_renewing_within_30_days=4, assets_warranty_expiring_within_30_days=2,
           total_unused_licenses=40, estimated_monthly_unused_license_cost=15900.0)
for k, v in exp.items(): check(f"summary {k}={v}", s[k] == v, f"got {s[k]}")
e = c.get("/dashboard/expenses").json()
check("expenses totals", e["monthly_total"] == 51791.67 and e["annual_total"] == 621500.0)
check("expenses has categories", len(e["by_category"]) >= 5 and len(e["by_provider"]) == 7)
u = c.get("/dashboard/upcoming-renewals").json()
check("upcoming renewals 4 / warranty 2", len(u["upcoming_renewals"]) == 4 and len(u["warranty_expiries"]) == 2, str(u["window_days"]))

# employees
r = c.post("/employees", json={"employee_id":"EMP100","employee_name":" Test User ","email":"Test.User@Example.com","department":"QA"})
check("create employee 201", r.status_code == 201 and r.json()["email"]=="test.user@example.com" and r.json()["employee_name"]=="Test User", r.text)
new_emp = r.json()["id"]
r = c.post("/employees", json={"employee_id":"EMP100","employee_name":"X","email":"x@example.com","department":"QA"})
check("dup employee id 409", r.status_code == 409 and "error" in r.json(), r.text)
r = c.post("/employees", json={"employee_id":"EMP101","employee_name":"X","email":"TEST.user@example.com","department":"QA"})
check("dup email 409", r.status_code == 409, r.text)
r = c.post("/employees", json={"employee_id":"EMP102","employee_name":"X","email":"bad","department":"QA"})
check("bad email 422", r.status_code == 422 and r.json()["error"]["details"][0]["field"] == "email", r.text)
check("filter dept", c.get("/employees?department=engineering").json()["count"] == 2)
check("filter status", c.get("/employees?status=Inactive").json()["count"] == 1)
check("search emp", c.get("/employees?search=priya").json()["count"] == 1)
check("emp 404", c.get("/employees/9999").status_code == 404)
check("emp bad id 422", c.get("/employees/abc").status_code == 422)
r = c.patch(f"/employees/{new_emp}", json={"department":"Support"})
check("patch employee", r.status_code == 200 and r.json()["department"]=="Support", r.text)
check("patch empty 422", c.patch(f"/employees/{new_emp}", json={}).status_code == 422)
check("patch null 422", c.patch(f"/employees/{new_emp}", json={"department":None}).status_code == 422)
check("patch dup email 409", c.patch(f"/employees/{new_emp}", json={"email":"priya.nair@example.com"}).status_code == 409)
check("patch same own email ok", c.patch(f"/employees/{new_emp}", json={"email":"test.user@example.com"}).status_code == 200)
d = c.get("/employees/1").json()
check("employee detail assets", d["assigned_assets_count"] == 1 and d["assigned_assets"][0]["asset_code"]=="AST-001", str(d))

# assets
base = dict(asset_code="AST-100", asset_name="Test Laptop", asset_category="Laptop", brand="HP", model="X1",
            serial_number="SN-1", purchase_date="2026-01-01", purchase_price="50000.50", warranty_expiry_date="2027-01-01")
r = c.post("/assets", json=base)
check("create asset Available", r.status_code == 201 and r.json()["asset_status"]=="Available" and r.json()["purchase_price"]==50000.5, r.text)
aid = r.json()["id"]
check("dup asset code 409", c.post("/assets", json=base).status_code == 409)
check("price 0 -> 422", c.post("/assets", json={**base,"asset_code":"A2","purchase_price":0}).status_code == 422)
check("price neg -> 422", c.post("/assets", json={**base,"asset_code":"A2","purchase_price":-5}).status_code == 422)
r = c.post("/assets", json={**base,"asset_code":"A2","warranty_expiry_date":"2025-12-31"})
check("warranty<purchase 422", r.status_code == 422 and "Warranty" in r.json()["error"]["message"], r.text)
check("bad category 422", c.post("/assets", json={**base,"asset_code":"A2","asset_category":"Toaster"}).status_code == 422)
# assignment rules
emp_active, emp_inactive = 2, 6
r = c.post(f"/assets/{aid}/assign", json={"employee_id": emp_inactive})
check("assign to inactive 409", r.status_code == 409, r.text)
r = c.post(f"/assets/{aid}/assign", json={"employee_id": 9999})
check("assign unknown employee 404", r.status_code == 404)
r = c.post(f"/assets/{aid}/assign", json={"employee_id": emp_active})
check("assign ok", r.status_code == 200 and r.json()["asset_status"]=="Assigned" and r.json()["assigned_employee"]["employee_name"]=="Priya Nair", r.text)
r = c.post(f"/assets/{aid}/assign", json={"employee_id": 3})
check("double assign 409", r.status_code == 409 and "already assigned" in r.json()["error"]["message"], r.text)
mid = c.get("/assets?status=Under Maintenance").json()["items"][0]["id"]
check("assign maintenance 409", c.post(f"/assets/{mid}/assign", json={"employee_id": emp_active}).status_code == 409)
rid = c.get("/assets?status=Retired").json()["items"][0]["id"]
check("assign retired 409", c.post(f"/assets/{rid}/assign", json={"employee_id": emp_active}).status_code == 409)
check("assigned filter", c.get(f"/assets?assigned_employee_id={emp_active}").json()["count"] == 2)
r = c.patch(f"/assets/{aid}", json={"asset_status":"Under Maintenance"})
check("status change frees employee", r.status_code == 200 and r.json()["assigned_employee_id"] is None and r.json()["asset_status"]=="Under Maintenance", r.text)
check("patch status Assigned blocked", c.patch(f"/assets/{aid}", json={"asset_status":"Assigned"}).status_code == 409)
check("patch only warranty before purchase 422", c.patch(f"/assets/{aid}", json={"warranty_expiry_date":"2020-01-01"}).status_code == 422)
check("patch notes", c.patch(f"/assets/{aid}", json={"notes":"hello"}).json()["notes"]=="hello")
check("patch code dup 409", c.patch(f"/assets/{aid}", json={"asset_code":"AST-001"}).status_code == 409)
check("unassign not assigned 409", c.post(f"/assets/{aid}/unassign").status_code == 409)
c.patch(f"/assets/{aid}", json={"asset_status":"Available"})
c.post(f"/assets/{aid}/assign", json={"employee_id": emp_active})
r = c.post(f"/assets/{aid}/unassign")
check("unassign ok", r.status_code == 200 and r.json()["asset_status"]=="Available" and r.json()["assigned_employee"] is None, r.text)
r = c.post("/assets", json={**base,"asset_code":"AST-101","assigned_employee_id":emp_active})
check("create assigned", r.status_code == 201 and r.json()["asset_status"]=="Assigned", r.text)
r = c.post("/assets", json={**base,"asset_code":"AST-102","assigned_employee_id":emp_inactive})
check("create assigned to inactive 409", r.status_code == 409)
check("search serial", c.get("/assets?search=SN-APL-100231").json()["count"] == 1)
check("search name", c.get("/assets?search=macbook").json()["count"] == 1)
check("search percent safe", c.get("/assets?search=%25").json()["count"] == 0)
items = c.get("/assets?sort_by=purchase_price&order=desc").json()["items"]
check("sort price desc", items[0]["asset_code"]=="AST-001" and all(items[i]["purchase_price"]>=items[i+1]["purchase_price"] for i in range(len(items)-1)))
items = c.get("/assets?sort_by=purchase_date&order=asc").json()["items"]
check("sort date asc", [i["purchase_date"] for i in items] == sorted(i["purchase_date"] for i in items))
check("filter combo", c.get("/assets?status=Available&category=Laptop").status_code == 200)
check("asset 404", c.get("/assets/9999").status_code == 404)
check("bad sort 422", c.get("/assets?sort_by=hack").status_code == 422)

# subscriptions
subs = c.get("/subscriptions").json()["items"]
gw = [x for x in subs if x["subscription_name"]=="Google Workspace"][0]
check("sub computed", gw["monthly_equivalent_cost"]==10000 and gw["annual_equivalent_cost"]==120000 and gw["license_utilization_percent"]==92.0 and gw["unused_licenses"]==4, str(gw))
gh = [x for x in subs if x["subscription_name"]=="GitHub Team"][0]
check("yearly calc", gh["monthly_equivalent_cost"]==2000 and gh["annual_equivalent_cost"]==24000 and gh["low_utilization"] is True and gh["estimated_unused_license_cost"]==1200)
check("cancelled not low-flagged", [x for x in subs if x["subscription_status"]=="Cancelled"][0]["low_utilization"] is False)
check("filter status+cycle", c.get("/subscriptions?status=Active&billing_cycle=Monthly").json()["count"] == 2)
check("low util filter", c.get("/subscriptions?low_utilization=true&status=Active").json()["count"] == 3)
check("renewing 30", c.get("/subscriptions?renewing_within_days=30").json()["count"] == 4)
sb = dict(subscription_name="Test Sub", service_provider="Acme", subscription_category="Security", subscription_cost="1000",
          billing_cycle="Monthly", subscription_start_date="2026-12-01", next_renewal_date="2027-01-15", total_licenses=10, used_licenses=3)
r = c.post("/subscriptions", json=sb); sid = r.json()["id"]
check("create sub 201 defaults", r.status_code == 201 and r.json()["subscription_status"]=="Active" and r.json()["auto_renewal"] is True, r.text)
check("cost 0 422", c.post("/subscriptions", json={**sb,"subscription_cost":0}).status_code == 422)
check("licenses 0 422", c.post("/subscriptions", json={**sb,"total_licenses":0}).status_code == 422)
r = c.post("/subscriptions", json={**sb,"used_licenses":11})
check("used>total 422", r.status_code == 422 and "Used licenses" in r.json()["error"]["message"], r.text)
check("renewal<start 422", c.post("/subscriptions", json={**sb,"next_renewal_date":"2026-11-01"}).status_code == 422)
check("patch used>total 422", c.patch(f"/subscriptions/{sid}", json={"used_licenses":50}).status_code == 422)
check("patch total<used 422", c.patch(f"/subscriptions/{sid}", json={"total_licenses":2}).status_code == 422)
check("patch cost", c.patch(f"/subscriptions/{sid}", json={"subscription_cost":"2500.75"}).json()["subscription_cost"]==2500.75)
check("patch autorenew", c.patch(f"/subscriptions/{sid}", json={"auto_renewal":False}).json()["auto_renewal"] is False)
# renewal examples from the assignment: 15 Jan 2027
def renew_from(cycle, d):
    r = c.post("/subscriptions", json={**sb,"billing_cycle":cycle,"subscription_start_date":"2026-01-01","next_renewal_date":d})
    i = r.json()["id"]; rr = c.post(f"/subscriptions/{i}/renew"); return rr.json()["next_renewal_date"]
check("renew monthly", renew_from("Monthly","2027-01-15")=="2027-02-15")
check("renew quarterly", renew_from("Quarterly","2027-01-15")=="2027-04-15")
check("renew half", renew_from("Half-Yearly","2027-01-15")=="2027-07-15")
check("renew yearly", renew_from("Yearly","2027-01-15")=="2028-01-15")
check("renew month-end", renew_from("Monthly","2027-01-31")=="2027-02-28")
cid = [x for x in subs if x["subscription_status"]=="Cancelled"][0]["id"]
check("renew cancelled 409", c.post(f"/subscriptions/{cid}/renew").status_code == 409)
check("renew 404", c.post("/subscriptions/9999/renew").status_code == 404)
# status change excludes from totals
before = c.get("/dashboard/summary").json()["active_subscriptions"]
c.patch(f"/subscriptions/{sid}", json={"subscription_status":"Cancelled"})
after = c.get("/dashboard/summary").json()["active_subscriptions"]
check("cancel drops from active count", after == before-1, f"{before}->{after}")
check("unknown route 404 format", c.get("/nope").json()["error"]["status"] == 404)
check("CORS header", c.options("/assets", headers={"Origin":"http://localhost:5173","Access-Control-Request-Method":"GET"}).headers.get("access-control-allow-origin")=="http://localhost:5173")
print("\nFAILED:", fails if fails else "none")
