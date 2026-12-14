// Form used to create a subscription and to edit all of its details.
import { useState } from "react";
import { Button, Input, Select, TextArea } from "./ui.jsx";

export const SUB_CATEGORIES = [
  "Productivity Software", "Cloud Infrastructure", "Artificial Intelligence", "Developer Tools",
  "Security", "Domain and Hosting", "Communication", "Other",
];
export const BILLING_CYCLES = ["Monthly", "Quarterly", "Half-Yearly", "Yearly"];
export const SUB_STATUSES = ["Active", "Expired", "Cancelled"];

export const emptySubscription = {
  subscription_name: "", service_provider: "", subscription_category: "", subscription_cost: "",
  billing_cycle: "Monthly", subscription_start_date: "", next_renewal_date: "", total_licenses: "",
  used_licenses: "0", subscription_status: "Active", auto_renewal: "true", notes: "",
};

export const subscriptionToForm = (s) => ({
  subscription_name: s.subscription_name, service_provider: s.service_provider,
  subscription_category: s.subscription_category, subscription_cost: String(s.subscription_cost),
  billing_cycle: s.billing_cycle, subscription_start_date: s.subscription_start_date,
  next_renewal_date: s.next_renewal_date, total_licenses: String(s.total_licenses),
  used_licenses: String(s.used_licenses), subscription_status: s.subscription_status,
  auto_renewal: String(s.auto_renewal), notes: s.notes || "",
});

export function validateSubscription(v) {
  const e = {};
  if (!v.subscription_name.trim()) e.subscription_name = "Subscription name is required";
  if (!v.service_provider.trim()) e.service_provider = "Service provider is required";
  if (!v.subscription_category) e.subscription_category = "Choose a category";
  if (!v.subscription_start_date) e.subscription_start_date = "Start date is required";
  if (!v.next_renewal_date) e.next_renewal_date = "Next renewal date is required";

  const cost = String(v.subscription_cost).trim();
  if (!cost) e.subscription_cost = "Subscription cost is required";
  else if (!/^\d+(\.\d{1,2})?$/.test(cost)) e.subscription_cost = "Enter a valid amount (max 2 decimals)";
  else if (Number(cost) <= 0) e.subscription_cost = "Subscription cost must be greater than zero";

  const total = String(v.total_licenses).trim();
  const used = String(v.used_licenses).trim();
  if (!total) e.total_licenses = "Number of licenses is required";
  else if (!/^\d+$/.test(total) || Number(total) <= 0) e.total_licenses = "Licenses must be a whole number greater than zero";
  if (used === "") e.used_licenses = "Used licenses is required";
  else if (!/^\d+$/.test(used)) e.used_licenses = "Used licenses must be a whole number (0 or more)";
  else if (!e.total_licenses && Number(used) > Number(total)) e.used_licenses = "Used licenses cannot exceed purchased licenses";

  if (v.subscription_start_date && v.next_renewal_date && v.next_renewal_date < v.subscription_start_date) {
    e.next_renewal_date = "Next renewal date cannot be earlier than the start date";
  }
  return e;
}

export function subscriptionPayload(v) {
  return {
    subscription_name: v.subscription_name.trim(),
    service_provider: v.service_provider.trim(),
    subscription_category: v.subscription_category,
    subscription_cost: String(v.subscription_cost).trim(),
    billing_cycle: v.billing_cycle,
    subscription_start_date: v.subscription_start_date,
    next_renewal_date: v.next_renewal_date,
    total_licenses: Number(v.total_licenses),
    used_licenses: Number(v.used_licenses),
    subscription_status: v.subscription_status,
    auto_renewal: v.auto_renewal === "true",
    notes: v.notes.trim() || null,
  };
}

export default function SubscriptionForm({ initial, submitLabel, onSubmit, onCancel }) {
  const [values, setValues] = useState(initial);
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState("");
  const [busy, setBusy] = useState(false);

  const set = (key) => (e) => setValues((v) => ({ ...v, [key]: e.target.value }));

  async function handleSubmit(e) {
    e.preventDefault();
    const found = validateSubscription(values);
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
        <Input label="Subscription name" required maxLength={150} placeholder="e.g. Google Workspace" value={values.subscription_name} onChange={set("subscription_name")} error={errors.subscription_name} />
        <Input label="Service provider" required maxLength={100} placeholder="e.g. Google" value={values.service_provider} onChange={set("service_provider")} error={errors.service_provider} />
        <Select label="Category" required placeholder="Select category" options={SUB_CATEGORIES} value={values.subscription_category} onChange={set("subscription_category")} error={errors.subscription_category} />
        <Select label="Billing cycle" required options={BILLING_CYCLES} value={values.billing_cycle} onChange={set("billing_cycle")} error={errors.billing_cycle} />
        <Input label="Cost per billing cycle (INR)" type="number" step="0.01" min="0" required placeholder="0.00" value={values.subscription_cost} onChange={set("subscription_cost")} error={errors.subscription_cost} />
        <Select label="Status" required options={SUB_STATUSES} value={values.subscription_status} onChange={set("subscription_status")} error={errors.subscription_status} />
        <Input label="Subscription start date" type="date" required value={values.subscription_start_date} onChange={set("subscription_start_date")} error={errors.subscription_start_date} />
        <Input label="Next renewal date" type="date" required min={values.subscription_start_date || undefined} value={values.next_renewal_date} onChange={set("next_renewal_date")} error={errors.next_renewal_date} />
        <Input label="Number of licenses" type="number" min="1" step="1" required value={values.total_licenses} onChange={set("total_licenses")} error={errors.total_licenses} />
        <Input label="Used licenses" type="number" min="0" step="1" required value={values.used_licenses} onChange={set("used_licenses")} error={errors.used_licenses} />
        <Select label="Auto-renewal" options={[{ value: "true", label: "Yes" }, { value: "false", label: "No" }]} value={values.auto_renewal} onChange={set("auto_renewal")} error={errors.auto_renewal} hint="Informational only. No payment is made." />
      </div>
      <TextArea label="Additional notes" value={values.notes} onChange={set("notes")} error={errors.notes} />
      <div className="flex justify-end gap-2 pt-2">
        {onCancel && <Button type="button" variant="secondary" onClick={onCancel} disabled={busy}>Cancel</Button>}
        <Button type="submit" busy={busy}>{submitLabel}</Button>
      </div>
    </form>
  );
}
