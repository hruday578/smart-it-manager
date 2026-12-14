import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { api } from "../api.js";
import SubscriptionForm, { subscriptionPayload, subscriptionToForm } from "../components/SubscriptionForm.jsx";
import { useToast } from "../components/Toast.jsx";
import { Badge, Button, Card, ConfirmDialog, ErrorBox, InfoRow, PageHeader, ProgressBar, Spinner, StatusBadge } from "../components/ui.jsx";
import { daysLabel, formatDate, formatINR } from "../format.js";
import { useFetch } from "../hooks.js";

function Metric({ label, value, hint, tone }) {
  return (
    <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
      <p className="text-xs uppercase tracking-wide text-slate-500">{label}</p>
      <p className={`mt-1 text-lg font-semibold ${tone || "text-slate-900"}`}>{value}</p>
      {hint && <p className="text-xs text-slate-500">{hint}</p>}
    </div>
  );
}

export default function SubscriptionDetailPage() {
  const { id } = useParams();
  const toast = useToast();
  const sub = useFetch(() => api.subscriptions.get(id), [id]);
  const [editing, setEditing] = useState(false);
  const [confirmRenew, setConfirmRenew] = useState(false);
  const [busy, setBusy] = useState("");

  if (sub.loading && !sub.data) return <Spinner label="Loading subscription..." />;
  if (sub.error) {
    return (
      <div>
        <ErrorBox error={sub.error} onRetry={sub.reload} />
        <Link to="/subscriptions" className="mt-4 inline-block text-sm text-indigo-600 hover:underline">Back to subscriptions</Link>
      </div>
    );
  }

  const s = sub.data;
  const isActive = s.subscription_status === "Active";

  async function saveDetails(values) {
    const next = subscriptionPayload(values);
    const current = subscriptionPayload(subscriptionToForm(s));
    const changes = {};
    Object.keys(next).forEach((k) => {
      const same = k === "subscription_cost" ? Number(next[k]) === Number(current[k]) : next[k] === current[k];
      if (!same) changes[k] = next[k];
    });
    if (Object.keys(changes).length === 0) {
      toast.success("No changes to save.");
      setEditing(false);
      return;
    }
    await api.subscriptions.update(id, changes); // errors are shown inside the form
    toast.success("Subscription updated.");
    setEditing(false);
    sub.reload();
  }

  async function renew() {
    setBusy("renew");
    try {
      const updated = await api.subscriptions.renew(id);
      toast.success(`Renewed. Next renewal date is ${formatDate(updated.next_renewal_date)}.`);
      sub.reload();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy("");
      setConfirmRenew(false);
    }
  }

  async function toggleAutoRenewal() {
    setBusy("auto");
    try {
      await api.subscriptions.update(id, { auto_renewal: !s.auto_renewal });
      toast.success(`Auto-renewal ${!s.auto_renewal ? "enabled" : "disabled"}.`);
      sub.reload();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy("");
    }
  }

  return (
    <div>
      <PageHeader title={s.subscription_name} subtitle={`${s.service_provider} · ${s.subscription_category}`}>
        <Link to="/subscriptions"><Button variant="secondary">Back to subscriptions</Button></Link>
        {isActive && <Button onClick={() => setConfirmRenew(true)}>Renew subscription</Button>}
      </PageHeader>

      {!isActive && (
        <div className="mb-4 rounded-lg border border-slate-200 bg-slate-100 px-4 py-3 text-sm text-slate-700">
          This subscription is <b>{s.subscription_status}</b>, so it is excluded from recurring expense totals and cannot be renewed.
        </div>
      )}

      <div className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <Metric label="Monthly equivalent" value={formatINR(s.monthly_equivalent_cost)} />
        <Metric label="Annual equivalent" value={formatINR(s.annual_equivalent_cost)} />
        <Metric label="License utilization" value={`${s.license_utilization_percent}%`} hint={`${s.used_licenses} of ${s.total_licenses} used`} tone={s.low_utilization ? "text-red-600" : undefined} />
        <Metric label="Unused licenses" value={s.unused_licenses} />
        <Metric label="Est. monthly unused cost" value={formatINR(s.estimated_unused_license_cost)} hint="Estimate, not actual savings" />
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <Card title="Subscription details" actions={!editing && <Button variant="secondary" className="!px-3 !py-1.5" onClick={() => setEditing(true)}>Edit details</Button>}>
            {editing ? (
              <SubscriptionForm key={s.updated_at} initial={subscriptionToForm(s)} submitLabel="Save changes" onSubmit={saveDetails} onCancel={() => setEditing(false)} />
            ) : (
              <dl className="divide-y divide-slate-100">
                <InfoRow label="Subscription name">{s.subscription_name}</InfoRow>
                <InfoRow label="Service provider">{s.service_provider}</InfoRow>
                <InfoRow label="Category">{s.subscription_category}</InfoRow>
                <InfoRow label="Cost">{formatINR(s.subscription_cost)} ({s.billing_cycle})</InfoRow>
                <InfoRow label="Billing cycle">{s.billing_cycle}</InfoRow>
                <InfoRow label="Start date">{formatDate(s.subscription_start_date)}</InfoRow>
                <InfoRow label="Next renewal date">
                  {formatDate(s.next_renewal_date)}
                  {isActive && <span className="ml-2"><Badge tone={s.days_until_renewal <= 7 ? "red" : s.days_until_renewal <= 30 ? "amber" : "slate"}>{daysLabel(s.days_until_renewal)}</Badge></span>}
                </InfoRow>
                <InfoRow label="Licenses">
                  <div className="max-w-xs">
                    {s.used_licenses} used of {s.total_licenses}
                    <div className="mt-1"><ProgressBar percent={s.license_utilization_percent} low={s.low_utilization} /></div>
                  </div>
                </InfoRow>
                <InfoRow label="Status"><StatusBadge status={s.subscription_status} /></InfoRow>
                <InfoRow label="Auto-renewal">{s.auto_renewal ? "Enabled" : "Disabled"}</InfoRow>
                <InfoRow label="Notes">{s.notes || "-"}</InfoRow>
              </dl>
            )}
          </Card>
        </div>

        <div className="space-y-6">
          <Card title="Quick actions">
            <div className="space-y-3">
              <Button variant="secondary" className="w-full" busy={busy === "auto"} onClick={toggleAutoRenewal}>
                {s.auto_renewal ? "Disable auto-renewal" : "Enable auto-renewal"}
              </Button>
              <p className="text-xs text-slate-500">Auto-renewal is informational only. No payment is made.</p>
              {s.low_utilization && (
                <p className="rounded-md bg-red-50 p-2 text-xs text-red-800">
                  Only {s.license_utilization_percent}% of licenses are used. Consider reducing the number of licenses at the next renewal.
                </p>
              )}
            </div>
          </Card>
        </div>
      </div>

      {confirmRenew && (
        <ConfirmDialog
          title="Renew subscription?" confirmLabel="Renew" busy={busy === "renew"}
          message={`The next renewal date will move forward by one ${s.billing_cycle.toLowerCase()} cycle, from ${formatDate(s.next_renewal_date)}.`}
          onCancel={() => setConfirmRenew(false)} onConfirm={renew}
        />
      )}
    </div>
  );
}
