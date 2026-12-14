import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { api } from "../api.js";
import { BILLING_CYCLES, SUB_CATEGORIES, SUB_STATUSES } from "../components/SubscriptionForm.jsx";
import { Badge, Button, EmptyState, ErrorBox, FilterBar, Input, PageHeader, ProgressBar, Select, Spinner, StatusBadge, TableWrap, Td, Th } from "../components/ui.jsx";
import { daysLabel, formatDate, formatINR } from "../format.js";
import { useDebounced, useFetch } from "../hooks.js";

const SORTS = [
  { label: "Renewal date: soonest first", sort_by: "next_renewal_date", order: "asc" },
  { label: "Cost: high to low", sort_by: "subscription_cost", order: "desc" },
  { label: "Cost: low to high", sort_by: "subscription_cost", order: "asc" },
  { label: "Name (A to Z)", sort_by: "subscription_name", order: "asc" },
];

export default function SubscriptionsPage() {
  const navigate = useNavigate();
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [cycle, setCycle] = useState("");
  const [category, setCategory] = useState("");
  const [lowOnly, setLowOnly] = useState(false);
  const [sortIndex, setSortIndex] = useState(0);
  const q = useDebounced(search);
  const sort = SORTS[sortIndex];

  const { data, loading, error, reload } = useFetch(
    () => api.subscriptions.list({
      search: q, status, billing_cycle: cycle, category,
      low_utilization: lowOnly ? "true" : "", sort_by: sort.sort_by, order: sort.order,
    }),
    [q, status, cycle, category, lowOnly, sortIndex]
  );

  const hasFilters = search || status || cycle || category || lowOnly;
  const clear = () => { setSearch(""); setStatus(""); setCycle(""); setCategory(""); setLowOnly(false); };

  return (
    <div>
      <PageHeader title="Subscriptions" subtitle="Software, cloud and other recurring technology costs.">
        <Link to="/subscriptions/new"><Button>+ Add subscription</Button></Link>
      </PageHeader>

      <FilterBar>
        <Input label="Search" placeholder="Name or provider" value={search} onChange={(e) => setSearch(e.target.value)} />
        <Select label="Status" placeholder="All statuses" options={SUB_STATUSES} value={status} onChange={(e) => setStatus(e.target.value)} />
        <Select label="Billing cycle" placeholder="All cycles" options={BILLING_CYCLES} value={cycle} onChange={(e) => setCycle(e.target.value)} />
        <Select label="Category" placeholder="All categories" options={SUB_CATEGORIES} value={category} onChange={(e) => setCategory(e.target.value)} />
        <Select label="Sort by" options={SORTS.map((s, i) => ({ value: String(i), label: s.label }))} value={String(sortIndex)} onChange={(e) => setSortIndex(Number(e.target.value))} />
        <label className="flex items-end gap-2 pb-2 text-sm text-slate-700">
          <input type="checkbox" className="h-4 w-4" checked={lowOnly} onChange={(e) => setLowOnly(e.target.checked)} />
          Only low license utilization (below 50%)
        </label>
        {hasFilters && <div className="flex items-end"><Button variant="secondary" onClick={clear}>Clear filters</Button></div>}
      </FilterBar>

      {loading && !data ? <Spinner label="Loading subscriptions..." /> : error ? <ErrorBox error={error} onRetry={reload} /> : data.items.length === 0 ? (
        <EmptyState
          title={hasFilters ? "No subscriptions match your filters" : "No subscriptions yet"}
          message={hasFilters ? "Try changing or clearing the filters." : "Add your first subscription to start tracking costs."}
          action={hasFilters ? <Button variant="secondary" onClick={clear}>Clear filters</Button> : <Link to="/subscriptions/new"><Button>+ Add subscription</Button></Link>}
        />
      ) : (
        <>
          <p className="mb-2 text-sm text-slate-500">{data.count} subscription{data.count === 1 ? "" : "s"}{loading ? " (updating...)" : ""}</p>
          <TableWrap>
            <thead>
              <tr><Th>Subscription</Th><Th>Category</Th><Th className="text-right">Cost</Th><Th>Billing cycle</Th><Th>Next renewal</Th><Th className="min-w-44">License utilization</Th><Th>Status</Th></tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.items.map((s) => (
                <tr key={s.id} className={`cursor-pointer hover:bg-slate-50 ${s.low_utilization ? "bg-red-50/60" : ""}`} onClick={() => navigate(`/subscriptions/${s.id}`)}>
                  <Td>
                    <Link to={`/subscriptions/${s.id}`} onClick={(e) => e.stopPropagation()} className="font-medium text-indigo-600 hover:underline">{s.subscription_name}</Link>
                    <div className="text-xs text-slate-500">{s.service_provider}</div>
                  </Td>
                  <Td>{s.subscription_category}</Td>
                  <Td className="text-right">{formatINR(s.subscription_cost)}</Td>
                  <Td>{s.billing_cycle}</Td>
                  <Td>
                    {formatDate(s.next_renewal_date)}
                    {s.subscription_status === "Active" && s.days_until_renewal >= 0 && s.days_until_renewal <= 30 && (
                      <div><Badge tone="amber">{daysLabel(s.days_until_renewal)}</Badge></div>
                    )}
                  </Td>
                  <Td>
                    <div className="flex items-center justify-between text-xs text-slate-600">
                      <span>{s.used_licenses}/{s.total_licenses} used</span>
                      <span className={s.low_utilization ? "font-semibold text-red-600" : ""}>{s.license_utilization_percent}%</span>
                    </div>
                    <div className="mt-1"><ProgressBar percent={s.license_utilization_percent} low={s.low_utilization} /></div>
                    {s.low_utilization && <div className="mt-1"><Badge tone="red">Low utilization</Badge></div>}
                  </Td>
                  <Td><StatusBadge status={s.subscription_status} /></Td>
                </tr>
              ))}
            </tbody>
          </TableWrap>
        </>
      )}
    </div>
  );
}
