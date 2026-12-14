// Form used to create an asset and to edit its details. Validates in the browser first,
// then shows any extra errors that come back from the backend.
import { useState } from "react";
import { Button, Input, Select, TextArea } from "./ui.jsx";

export const ASSET_CATEGORIES = ["Laptop", "Desktop", "Mobile Phone", "Monitor", "Networking Equipment", "Accessories", "Other"];
export const ASSET_STATUSES = ["Available", "Assigned", "Under Maintenance", "Retired"];

export const emptyAsset = {
  asset_code: "", asset_name: "", asset_category: "", brand: "", model: "", serial_number: "",
  purchase_date: "", purchase_price: "", warranty_expiry_date: "", assigned_employee_id: "", notes: "",
};

export const assetToForm = (a) => ({
  asset_code: a.asset_code, asset_name: a.asset_name, asset_category: a.asset_category, brand: a.brand,
  model: a.model, serial_number: a.serial_number, purchase_date: a.purchase_date,
  purchase_price: String(a.purchase_price), warranty_expiry_date: a.warranty_expiry_date,
  assigned_employee_id: "", notes: a.notes || "",
});

export function validateAsset(v) {
  const e = {};
  const need = (key, label) => !String(v[key]).trim() && (e[key] = `${label} is required`);
  need("asset_code", "Asset ID");
  need("asset_name", "Asset name");
  need("brand", "Brand");
  need("model", "Model");
  need("serial_number", "Serial number");
  if (!v.asset_category) e.asset_category = "Choose a category";
  if (!v.purchase_date) e.purchase_date = "Purchase date is required";
  if (!v.warranty_expiry_date) e.warranty_expiry_date = "Warranty expiry date is required";

  const price = String(v.purchase_price).trim();
  if (!price) e.purchase_price = "Purchase price is required";
  else if (!/^\d+(\.\d{1,2})?$/.test(price)) e.purchase_price = "Enter a valid amount (max 2 decimals)";
  else if (Number(price) <= 0) e.purchase_price = "Purchase price must be greater than zero";

  if (v.purchase_date && v.warranty_expiry_date && v.warranty_expiry_date < v.purchase_date) {
    e.warranty_expiry_date = "Warranty expiry date cannot be earlier than the purchase date";
  }
  return e;
}

// Turns form values into the JSON the backend expects
export function assetPayload(v) {
  return {
    asset_code: v.asset_code.trim(),
    asset_name: v.asset_name.trim(),
    asset_category: v.asset_category,
    brand: v.brand.trim(),
    model: v.model.trim(),
    serial_number: v.serial_number.trim(),
    purchase_date: v.purchase_date,
    purchase_price: String(v.purchase_price).trim(),
    warranty_expiry_date: v.warranty_expiry_date,
    notes: v.notes.trim() || null,
  };
}

export default function AssetForm({ initial, mode = "create", employees = [], submitLabel, onSubmit, onCancel }) {
  const [values, setValues] = useState(initial);
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState("");
  const [busy, setBusy] = useState(false);

  const set = (key) => (e) => setValues((v) => ({ ...v, [key]: e.target.value }));

  async function handleSubmit(e) {
    e.preventDefault();
    const found = validateAsset(values);
    setErrors(found);
    if (Object.keys(found).length) {
      setFormError("Please fix the highlighted fields.");
      return;
    }
    setBusy(true);
    setFormError("");
    try {
      await onSubmit(values);
    } catch (err) {
      setErrors(err.fieldErrors || {});
      setFormError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-4">
      {formError && <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800" role="alert">{formError}</div>}
      <div className="grid gap-4 sm:grid-cols-2">
        <Input label="Asset ID" required maxLength={30} placeholder="e.g. AST-011" value={values.asset_code} onChange={set("asset_code")} error={errors.asset_code} />
        <Input label="Asset name" required maxLength={150} placeholder="e.g. Dell Latitude 5440" value={values.asset_name} onChange={set("asset_name")} error={errors.asset_name} />
        <Select label="Category" required placeholder="Select category" options={ASSET_CATEGORIES} value={values.asset_category} onChange={set("asset_category")} error={errors.asset_category} />
        <Input label="Brand" required maxLength={80} value={values.brand} onChange={set("brand")} error={errors.brand} />
        <Input label="Model" required maxLength={100} value={values.model} onChange={set("model")} error={errors.model} />
        <Input label="Serial number" required maxLength={100} value={values.serial_number} onChange={set("serial_number")} error={errors.serial_number} />
        <Input label="Purchase date" type="date" required value={values.purchase_date} onChange={set("purchase_date")} error={errors.purchase_date} />
        <Input label="Purchase price (INR)" type="number" step="0.01" min="0" required placeholder="0.00" value={values.purchase_price} onChange={set("purchase_price")} error={errors.purchase_price} />
        <Input label="Warranty expiry date" type="date" required min={values.purchase_date || undefined} value={values.warranty_expiry_date} onChange={set("warranty_expiry_date")} error={errors.warranty_expiry_date} />
        {mode === "create" && (
          <Select
            label="Assigned employee (optional)"
            placeholder="Leave unassigned (status: Available)"
            options={employees.map((emp) => ({ value: String(emp.id), label: `${emp.employee_name} (${emp.employee_id})` }))}
            value={values.assigned_employee_id}
            onChange={set("assigned_employee_id")}
            error={errors.assigned_employee_id}
            hint="Only active employees are listed. Choosing one sets the status to Assigned."
          />
        )}
      </div>
      <TextArea label="Additional notes" value={values.notes} onChange={set("notes")} error={errors.notes} />
      <div className="flex justify-end gap-2 pt-2">
        {onCancel && <Button type="button" variant="secondary" onClick={onCancel} disabled={busy}>Cancel</Button>}
        <Button type="submit" busy={busy}>{submitLabel}</Button>
      </div>
    </form>
  );
}
