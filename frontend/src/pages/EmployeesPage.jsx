import { useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api.js";
import { useToast } from "../components/Toast.jsx";
import { Button, EmptyState, ErrorBox, FilterBar, Input, Modal, PageHeader, Select, Spinner, StatusBadge, TableWrap, Td, Th } from "../components/ui.jsx";
import { useDebounced, useFetch } from "../hooks.js";

const EMPTY = { employee_id: "", employee_name: "", email: "", department: "", employment_status: "Active" };
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function validate(v) {
  const e = {};
  if (!v.employee_id.trim()) e.employee_id = "Employee ID is required";
  if (!v.employee_name.trim()) e.employee_name = "Employee name is required";
  if (!v.email.trim()) e.email = "Email address is required";
  else if (!EMAIL_RE.test(v.email.trim())) e.email = "Enter a valid email address";
  if (!v.department.trim()) e.department = "Department is required";
  return e;
}

const toPayload = (v) => ({
  employee_id: v.employee_id.trim(),
  employee_name: v.employee_name.trim(),
  email: v.email.trim().toLowerCase(),
  department: v.department.trim(),
  employment_status: v.employment_status,
});

function EmployeeForm({ employee, departments, onSaved, onCancel }) {
  const toast = useToast();
  const isEdit = Boolean(employee);
  const [values, setValues] = useState(
    isEdit
      ? { employee_id: employee.employee_id, employee_name: employee.employee_name, email: employee.email, department: employee.department, employment_status: employee.employment_status }
      : EMPTY
  );
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (key) => (e) => setValues((v) => ({ ...v, [key]: e.target.value }));

  async function submit(e) {
    e.preventDefault();
    const found = validate(values);
    setErrors(found);
    if (Object.keys(found).length) {
      setFormError("Please fix the highlighted fields.");
      return;
    }
    setBusy(true);
    setFormError("");
    try {
      const next = toPayload(values);
      if (isEdit) {
        const current = toPayload({ ...employee });
        const changes = Object.fromEntries(Object.entries(next).filter(([k, v]) => v !== current[k]));
        if (Object.keys(changes).length === 0) {
          toast.success("No changes to save.");
          onCancel();
          return;
        }
        await api.employees.update(employee.id, changes);
        toast.success(`${next.employee_name} was updated.`);
      } else {
        await api.employees.create(next);
        toast.success(`${next.employee_name} was added.`);
      }
      onSaved();
    } catch (err) {
      setErrors(err.fieldErrors || {});
      setFormError(err.message);
    } finally {
      setBusy(false);
    }
  }

  const deactivatingWithAssets = isEdit && values.employment_status === "Inactive" && employee.assigned_assets_count > 0;

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      {formError && <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800" role="alert">{formError}</div>}
      <div className="grid gap-4 sm:grid-cols-2">
        <Input label="Employee ID" required maxLength={30} value={values.employee_id} onChange={set("employee_id")} error={errors.employee_id} placeholder="e.g. EMP007" />
        <Input label="Employee name" required maxLength={100} value={values.employee_name} onChange={set("employee_name")} error={errors.employee_name} />
        <Input label="Email address" type="email" required maxLength={150} value={values.email} onChange={set("email")} error={errors.email} />
        <div>
          <Input label="Department" required maxLength={80} list="department-options" value={values.department} onChange={set("department")} error={errors.department} />
          <datalist id="department-options">{departments.map((d) => <option key={d} value={d} />)}</datalist>
        </div>
        <Select label="Employment status" options={["Active", "Inactive"]} value={values.employment_status} onChange={set("employment_status")} error={errors.employment_status} hint="Only active employees can receive new assets." />
      </div>
      {deactivatingWithAssets && (
        <p className="rounded-md bg-amber-50 p-2 text-xs text-amber-800">
          This employee still has {employee.assigned_assets_count} asset(s) assigned. They stay assigned until you unassign them.
        </p>
      )}
      <div className="flex justify-end gap-2 pt-2">
        <Button type="button" variant="secondary" onClick={onCancel} disabled={busy}>Cancel</Button>
        <Button type="submit" busy={busy}>{isEdit ? "Save changes" : "Add employee"}</Button>
      </div>
    </form>
  );
}

function AssignedAssets({ employee }) {
  const { data, loading, error, reload } = useFetch(() => api.employees.get(employee.id), [employee.id]);
  if (loading && !data) return <Spinner label="Loading assets..." />;
  if (error) return <ErrorBox error={error} onRetry={reload} />;
  if (data.assigned_assets.length === 0) return <EmptyState title="No assets assigned" message={`${employee.employee_name} has no assets right now.`} />;
  return (
    <ul className="divide-y divide-slate-100">
      {data.assigned_assets.map((a) => (
        <li key={a.id} className="flex items-center justify-between py-3">
          <div>
            <Link to={`/assets/${a.id}`} className="font-medium text-indigo-600 hover:underline">{a.asset_name}</Link>
            <div className="text-xs text-slate-500">{a.asset_code} · {a.asset_category}</div>
          </div>
          <StatusBadge status={a.asset_status} />
        </li>
      ))}
    </ul>
  );
}

export default function EmployeesPage() {
  const [search, setSearch] = useState("");
  const [department, setDepartment] = useState("");
  const [status, setStatus] = useState("");
  const q = useDebounced(search);
  const [editing, setEditing] = useState(null); // null | "new" | employee object
  const [viewing, setViewing] = useState(null);

  const everyone = useFetch(() => api.employees.list(), []); // used to build the department filter
  const { data, loading, error, reload } = useFetch(() => api.employees.list({ search: q, department, status }), [q, department, status]);
  const departments = [...new Set((everyone.data?.items || []).map((e) => e.department))].sort();

  const hasFilters = search || department || status;
  const clear = () => { setSearch(""); setDepartment(""); setStatus(""); };
  const saved = () => { setEditing(null); reload(); everyone.reload(); };

  return (
    <div>
      <PageHeader title="Employees" subtitle="People who can be assigned IT assets.">
        <Button onClick={() => setEditing("new")}>+ Add employee</Button>
      </PageHeader>

      <FilterBar>
        <Input label="Search" placeholder="Name, email or employee ID" value={search} onChange={(e) => setSearch(e.target.value)} />
        <Select label="Department" placeholder="All departments" options={departments} value={department} onChange={(e) => setDepartment(e.target.value)} />
        <Select label="Status" placeholder="All statuses" options={["Active", "Inactive"]} value={status} onChange={(e) => setStatus(e.target.value)} />
        {hasFilters && <div className="flex items-end"><Button variant="secondary" onClick={clear}>Clear filters</Button></div>}
      </FilterBar>

      {loading && !data ? <Spinner label="Loading employees..." /> : error ? <ErrorBox error={error} onRetry={reload} /> : data.items.length === 0 ? (
        <EmptyState
          title={hasFilters ? "No employees match your filters" : "No employees yet"}
          message={hasFilters ? "Try changing or clearing the filters." : "Add your first employee to start assigning assets."}
          action={hasFilters ? <Button variant="secondary" onClick={clear}>Clear filters</Button> : <Button onClick={() => setEditing("new")}>+ Add employee</Button>}
        />
      ) : (
        <>
          <p className="mb-2 text-sm text-slate-500">{data.count} employee{data.count === 1 ? "" : "s"}{loading ? " (updating...)" : ""}</p>
          <TableWrap>
            <thead><tr><Th>Employee ID</Th><Th>Name</Th><Th>Email</Th><Th>Department</Th><Th>Status</Th><Th>Assets</Th><Th className="text-right">Actions</Th></tr></thead>
            <tbody className="divide-y divide-slate-100">
              {data.items.map((emp) => (
                <tr key={emp.id} className="hover:bg-slate-50">
                  <Td className="font-medium">{emp.employee_id}</Td>
                  <Td>{emp.employee_name}</Td>
                  <Td>{emp.email}</Td>
                  <Td>{emp.department}</Td>
                  <Td><StatusBadge status={emp.employment_status} /></Td>
                  <Td>
                    <button className="text-indigo-600 hover:underline" onClick={() => setViewing(emp)}>
                      {emp.assigned_assets_count} assigned
                    </button>
                  </Td>
                  <Td className="text-right"><Button variant="secondary" className="!px-3 !py-1.5" onClick={() => setEditing(emp)}>Edit</Button></Td>
                </tr>
              ))}
            </tbody>
          </TableWrap>
        </>
      )}

      {editing && (
        <Modal title={editing === "new" ? "Add employee" : "Edit employee"} onClose={() => setEditing(null)} wide>
          <EmployeeForm employee={editing === "new" ? null : editing} departments={departments} onSaved={saved} onCancel={() => setEditing(null)} />
        </Modal>
      )}
      {viewing && (
        <Modal title={`Assets assigned to ${viewing.employee_name}`} onClose={() => setViewing(null)}>
          <AssignedAssets employee={viewing} />
        </Modal>
      )}
    </div>
  );
}
