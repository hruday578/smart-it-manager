import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { api } from "../api.js";
import AssetForm, { assetPayload, assetToForm } from "../components/AssetForm.jsx";
import { useToast } from "../components/Toast.jsx";
import { Button, Card, ConfirmDialog, ErrorBox, InfoRow, PageHeader, Select, Spinner, StatusBadge, TextArea } from "../components/ui.jsx";
import { daysUntil, formatDate, formatINR } from "../format.js";
import { useFetch } from "../hooks.js";

function NotesEditor({ asset, onSave, busy }) {
  const [text, setText] = useState(asset.notes || "");
  const changed = text.trim() !== (asset.notes || "").trim();
  return (
    <div>
      <TextArea label="Additional notes" value={text} onChange={(e) => setText(e.target.value)} />
      <div className="mt-3 flex justify-end">
        <Button disabled={!changed} busy={busy} onClick={() => onSave(text.trim() || null)}>Save notes</Button>
      </div>
    </div>
  );
}

export default function AssetDetailPage() {
  const { id } = useParams();
  const toast = useToast();
  const asset = useFetch(() => api.assets.get(id), [id]);
  const employees = useFetch(() => api.employees.list({ status: "Active" }), []);

  const [editing, setEditing] = useState(false);
  const [assignTo, setAssignTo] = useState("");
  const [newStatus, setNewStatus] = useState("");
  const [confirmUnassign, setConfirmUnassign] = useState(false);
  const [busy, setBusy] = useState("");

  if (asset.loading && !asset.data) return <Spinner label="Loading asset..." />;
  if (asset.error) {
    return (
      <div>
        <ErrorBox error={asset.error} onRetry={asset.reload} />
        <Link to="/assets" className="mt-4 inline-block text-sm text-indigo-600 hover:underline">Back to assets</Link>
      </div>
    );
  }

  const a = asset.data;
  const statusValue = newStatus || a.asset_status;
  const statusOptions = a.asset_status === "Assigned" ? ["Assigned", "Available", "Under Maintenance", "Retired"] : ["Available", "Under Maintenance", "Retired"];
  const warrantyDays = daysUntil(a.warranty_expiry_date);

  // Runs one action with a busy indicator and a success/error message
  async function run(key, action, successMessage) {
    setBusy(key);
    try {
      await action();
      toast.success(successMessage);
      asset.reload();
      return true;
    } catch (err) {
      toast.error(err.message);
      return false;
    } finally {
      setBusy("");
    }
  }

  async function saveDetails(values) {
    const next = assetPayload(values);
    const current = assetPayload(assetToForm(a));
    const changes = {};
    Object.keys(next).forEach((k) => {
      const same = k === "purchase_price" ? Number(next[k]) === Number(current[k]) : next[k] === current[k];
      if (!same) changes[k] = next[k];
    });
    if (Object.keys(changes).length === 0) {
      toast.success("No changes to save.");
      setEditing(false);
      return;
    }
    await api.assets.update(id, changes); // errors are shown inside the form
    toast.success("Asset details updated.");
    setEditing(false);
    asset.reload();
  }

  return (
    <div>
      <PageHeader title={`${a.asset_name}`} subtitle={`${a.asset_code} · ${a.asset_category}`}>
        <Link to="/assets"><Button variant="secondary">Back to assets</Button></Link>
      </PageHeader>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card
            title="Asset details"
            actions={!editing && <Button variant="secondary" className="!px-3 !py-1.5" onClick={() => setEditing(true)}>Edit details</Button>}
          >
            {editing ? (
              <AssetForm key={a.updated_at} mode="edit" initial={assetToForm(a)} submitLabel="Save changes" onSubmit={saveDetails} onCancel={() => setEditing(false)} />
            ) : (
              <dl className="divide-y divide-slate-100">
                <InfoRow label="Asset ID">{a.asset_code}</InfoRow>
                <InfoRow label="Asset name">{a.asset_name}</InfoRow>
                <InfoRow label="Category">{a.asset_category}</InfoRow>
                <InfoRow label="Brand">{a.brand}</InfoRow>
                <InfoRow label="Model">{a.model}</InfoRow>
                <InfoRow label="Serial number">{a.serial_number}</InfoRow>
                <InfoRow label="Purchase date">{formatDate(a.purchase_date)}</InfoRow>
                <InfoRow label="Purchase price">{formatINR(a.purchase_price)}</InfoRow>
                <InfoRow label="Warranty expiry">
                  {formatDate(a.warranty_expiry_date)}
                  {a.asset_status !== "Retired" && warrantyDays < 0 && <span className="ml-2 text-xs font-normal text-red-600">(expired)</span>}
                  {a.asset_status !== "Retired" && warrantyDays >= 0 && warrantyDays <= 30 && <span className="ml-2 text-xs font-normal text-amber-600">(expires in {warrantyDays} days)</span>}
                </InfoRow>
                <InfoRow label="Status"><StatusBadge status={a.asset_status} /></InfoRow>
                <InfoRow label="Assigned employee">{a.assigned_employee ? `${a.assigned_employee.employee_name} (${a.assigned_employee.employee_id})` : "Unassigned"}</InfoRow>
                <InfoRow label="Last updated">{formatDate(a.updated_at.slice(0, 10))}</InfoRow>
              </dl>
            )}
          </Card>

          <Card title="Notes">
            <NotesEditor
              key={a.updated_at}
              asset={a}
              busy={busy === "notes"}
              onSave={(notes) => run("notes", () => api.assets.update(id, { notes }), "Notes updated.")}
            />
          </Card>
        </div>

        <div className="space-y-6">
          <Card title="Assignment">
            {a.asset_status === "Assigned" ? (
              <div>
                <p className="text-sm text-slate-500">Currently assigned to</p>
                <p className="mt-1 font-medium text-slate-900">{a.assigned_employee?.employee_name}</p>
                <p className="text-xs text-slate-500">{a.assigned_employee?.employee_id}</p>
                <Button variant="danger" className="mt-4 w-full" onClick={() => setConfirmUnassign(true)}>Unassign asset</Button>
              </div>
            ) : a.asset_status === "Available" ? (
              <div className="space-y-3">
                <p className="text-sm text-slate-500">This asset is available. Choose an active employee to assign it to.</p>
                {employees.error ? <ErrorBox error={employees.error} onRetry={employees.reload} /> : (
                  <Select
                    label="Employee" placeholder="Select employee"
                    options={(employees.data?.items || []).map((e) => ({ value: String(e.id), label: `${e.employee_name} (${e.employee_id})` }))}
                    value={assignTo} onChange={(e) => setAssignTo(e.target.value)}
                  />
                )}
                <Button
                  className="w-full" disabled={!assignTo} busy={busy === "assign"}
                  onClick={async () => { if (await run("assign", () => api.assets.assign(id, assignTo), "Asset assigned.")) setAssignTo(""); }}
                >
                  Assign asset
                </Button>
              </div>
            ) : (
              <p className="text-sm text-slate-500">Assets that are <b>{a.asset_status}</b> cannot be assigned. Change the status to Available first.</p>
            )}
          </Card>

          <Card title="Change status">
            <Select label="Status" options={statusOptions} value={statusValue} onChange={(e) => setNewStatus(e.target.value)} />
            {a.asset_status === "Assigned" && statusValue !== "Assigned" && (
              <p className="mt-2 rounded-md bg-amber-50 p-2 text-xs text-amber-800">Changing the status will also unassign this asset from {a.assigned_employee?.employee_name}.</p>
            )}
            <Button
              className="mt-3 w-full" variant="secondary" disabled={statusValue === a.asset_status} busy={busy === "status"}
              onClick={async () => { if (await run("status", () => api.assets.update(id, { asset_status: statusValue }), `Status changed to ${statusValue}.`)) setNewStatus(""); }}
            >
              Update status
            </Button>
          </Card>
        </div>
      </div>

      {confirmUnassign && (
        <ConfirmDialog
          danger title="Unassign asset?" confirmLabel="Unassign" busy={busy === "unassign"}
          message={`${a.asset_name} will be taken back from ${a.assigned_employee?.employee_name} and marked Available.`}
          onCancel={() => setConfirmUnassign(false)}
          onConfirm={async () => { await run("unassign", () => api.assets.unassign(id), "Asset unassigned."); setConfirmUnassign(false); }}
        />
      )}
    </div>
  );
}
