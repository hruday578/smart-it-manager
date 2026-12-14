import { Link } from "react-router-dom";
import { Bar, BarChart, CartesianGrid, Cell, Legend, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { api } from "../api.js";
import { Badge, Card, EmptyState, ErrorBox, PageHeader, Spinner, TableWrap, Td, Th } from "../components/ui.jsx";
import { daysLabel, formatDate, formatINR, formatNumber } from "../format.js";
import { useFetch } from "../hooks.js";

const STATUS_COLORS = { Available: "#10b981", Assigned: "#3b82f6", "Under Maintenance": "#f59e0b", Retired: "#94a3b8" };
const BAR_COLOR = "#6366f1";

function StatCard({ label, value, hint, tone = "slate" }) {
  const accent = { slate: "border-l-slate-300", blue: "border-l-blue-500", green: "border-l-emerald-500", amber: "border-l-amber-500", indigo: "border-l-indigo-500", red: "border-l-red-500" }[tone];
  return (
    <div className={`rounded-xl border border-l-4 border-slate-200 bg-white p-4 shadow-sm ${accent}`}>
      <p className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</p>
      <p className="mt-2 text-2xl font-semibold text-slate-900">{value}</p>
      {hint && <p className="mt-1 text-xs text-slate-500">{hint}</p>}
    </div>
  );
}

const ChartBox = ({ children }) => <div className="h-72 w-full">{children}</div>;
const NoData = () => <p className="py-16 text-center text-sm text-slate-500">No data to show yet.</p>;

export default function Dashboard() {
  // Everything on this page is fetched live from the backend (nothing is hardcoded).
  const { data, loading, error, reload } = useFetch(async () => {
    const [summary, expenses, upcoming] = await Promise.all([
      api.dashboard.summary(), api.dashboard.expenses(), api.dashboard.upcoming(30),
    ]);
    return { summary, expenses, upcoming };
  }, []);

  if (loading && !data) return <Spinner label="Loading dashboard..." />;
  if (error) return <ErrorBox error={error} onRetry={reload} />;

  const { summary: s, expenses: ex, upcoming } = data;
  const categoryData = ex.by_category.map((r) => ({ name: r.category, value: r.monthly_cost }));
  const providerData = ex.by_provider.map((r) => ({ name: r.provider, value: r.monthly_cost }));
  const utilData = ex.license_utilization.map((r) => ({ name: r.subscription_name, percent: r.utilization_percent, low: r.low_utilization }));

  return (
    <div>
      <PageHeader title="Technology Management Dashboard" subtitle={`Live overview as of ${formatDate(s.as_of_date)} (IST). All amounts in INR.`} />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Total IT assets" value={formatNumber(s.total_assets)} tone="indigo" />
        <StatCard label="Assigned assets" value={formatNumber(s.assigned_assets)} tone="blue" />
        <StatCard label="Available assets" value={formatNumber(s.available_assets)} tone="green" />
        <StatCard label="Assets under maintenance" value={formatNumber(s.assets_under_maintenance)} tone="amber" />
        <StatCard label="Total asset purchase value" value={formatINR(s.total_asset_purchase_value)} tone="indigo" />
        <StatCard label="Active subscriptions" value={formatNumber(s.active_subscriptions)} tone="blue" />
        <StatCard label="Est. monthly subscription expenses" value={formatINR(s.estimated_monthly_subscription_expenses)} tone="indigo" />
        <StatCard label="Est. annual subscription expenses" value={formatINR(s.estimated_annual_subscription_expenses)} tone="indigo" />
        <StatCard label="Renewing within 30 days" value={formatNumber(s.subscriptions_renewing_within_30_days)} tone="amber" hint="Active subscriptions" />
        <StatCard label="Warranty expiring within 30 days" value={formatNumber(s.assets_warranty_expiring_within_30_days)} tone="amber" hint="Non-retired assets" />
        <StatCard label="Total unused licenses" value={formatNumber(s.total_unused_licenses)} tone="red" />
        <StatCard label="Est. monthly unused license cost" value={formatINR(s.estimated_monthly_unused_license_cost)} tone="red" hint="Estimated allocation, not actual savings" />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Card title="Monthly subscription expenses by category">
          {categoryData.length === 0 ? <NoData /> : (
            <ChartBox>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={categoryData} layout="vertical" margin={{ left: 10, right: 20 }}>
                  <CartesianGrid strokeDasharray="3 3" horizontal={false} />
                  <XAxis type="number" tickFormatter={(v) => `₹${formatNumber(v)}`} fontSize={11} />
                  <YAxis type="category" dataKey="name" width={140} fontSize={11} />
                  <Tooltip formatter={(v) => formatINR(v)} />
                  <Bar dataKey="value" name="Monthly cost" fill={BAR_COLOR} radius={[0, 4, 4, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </ChartBox>
          )}
        </Card>

        <Card title="IT assets by status">
          {s.assets_by_status.length === 0 ? <NoData /> : (
            <ChartBox>
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={s.assets_by_status} dataKey="count" nameKey="label" innerRadius={55} outerRadius={95} paddingAngle={2} label={(d) => d.count}>
                    {s.assets_by_status.map((d) => <Cell key={d.label} fill={STATUS_COLORS[d.label] || "#64748b"} />)}
                  </Pie>
                  <Tooltip />
                  <Legend />
                </PieChart>
              </ResponsiveContainer>
            </ChartBox>
          )}
        </Card>

        <Card title="IT assets by category">
          {s.assets_by_category.length === 0 ? <NoData /> : (
            <ChartBox>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={s.assets_by_category} margin={{ left: -10, right: 10 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="label" fontSize={10} interval={0} angle={-20} textAnchor="end" height={60} />
                  <YAxis allowDecimals={false} fontSize={11} />
                  <Tooltip />
                  <Bar dataKey="count" name="Assets" fill="#0ea5e9" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </ChartBox>
          )}
        </Card>

        <Card title="License utilization (%) - red means below 50%">
          {utilData.length === 0 ? <NoData /> : (
            <ChartBox>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={utilData} layout="vertical" margin={{ left: 10, right: 20 }}>
                  <CartesianGrid strokeDasharray="3 3" horizontal={false} />
                  <XAxis type="number" domain={[0, 100]} unit="%" fontSize={11} />
                  <YAxis type="category" dataKey="name" width={130} fontSize={11} />
                  <Tooltip formatter={(v) => `${v}%`} />
                  <Bar dataKey="percent" name="Utilization" radius={[0, 4, 4, 0]}>
                    {utilData.map((d) => <Cell key={d.name} fill={d.low ? "#ef4444" : "#10b981"} />)}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </ChartBox>
          )}
        </Card>

        <Card title="Monthly equivalent expenses by service provider" className="lg:col-span-2">
          {providerData.length === 0 ? <NoData /> : (
            <ChartBox>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={providerData} margin={{ left: 10, right: 10 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="name" fontSize={11} interval={0} />
                  <YAxis tickFormatter={(v) => `₹${formatNumber(v)}`} fontSize={11} width={80} />
                  <Tooltip formatter={(v) => formatINR(v)} />
                  <Bar dataKey="value" name="Monthly cost" fill="#8b5cf6" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </ChartBox>
          )}
        </Card>
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-2">
        <section>
          <h2 className="mb-2 text-sm font-semibold text-slate-700">Upcoming renewals (next 30 days)</h2>
          {upcoming.upcoming_renewals.length === 0 ? (
            <EmptyState title="No upcoming renewals" message="No active subscription renews in the next 30 days." />
          ) : (
            <TableWrap>
              <thead><tr><Th>Subscription</Th><Th>Cost</Th><Th>Renewal date</Th><Th>When</Th><Th>Auto-renew</Th></tr></thead>
              <tbody className="divide-y divide-slate-100">
                {upcoming.upcoming_renewals.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50">
                    <Td>
                      <Link to={`/subscriptions/${r.id}`} className="font-medium text-indigo-600 hover:underline">{r.subscription_name}</Link>
                      <div className="text-xs text-slate-500">{r.service_provider}</div>
                    </Td>
                    <Td>{formatINR(r.subscription_cost)}<div className="text-xs text-slate-500">{r.billing_cycle}</div></Td>
                    <Td>{formatDate(r.next_renewal_date)}</Td>
                    <Td><Badge tone={r.days_remaining <= 7 ? "red" : "amber"}>{daysLabel(r.days_remaining)}</Badge></Td>
                    <Td>{r.auto_renewal ? "Yes" : "No"}</Td>
                  </tr>
                ))}
              </tbody>
            </TableWrap>
          )}
        </section>

        <section>
          <h2 className="mb-2 text-sm font-semibold text-slate-700">Warranty expiring (next 30 days)</h2>
          {upcoming.warranty_expiries.length === 0 ? (
            <EmptyState title="No warranties expiring soon" message="No non-retired asset has a warranty ending in the next 30 days." />
          ) : (
            <TableWrap>
              <thead><tr><Th>Asset</Th><Th>Category</Th><Th>Assigned to</Th><Th>Warranty ends</Th><Th>When</Th></tr></thead>
              <tbody className="divide-y divide-slate-100">
                {upcoming.warranty_expiries.map((a) => (
                  <tr key={a.id} className="hover:bg-slate-50">
                    <Td>
                      <Link to={`/assets/${a.id}`} className="font-medium text-indigo-600 hover:underline">{a.asset_code}</Link>
                      <div className="text-xs text-slate-500">{a.asset_name}</div>
                    </Td>
                    <Td>{a.asset_category}</Td>
                    <Td>{a.assigned_employee_name || <span className="text-slate-400">Unassigned</span>}</Td>
                    <Td>{formatDate(a.warranty_expiry_date)}</Td>
                    <Td><Badge tone={a.days_remaining <= 7 ? "red" : "amber"}>{daysLabel(a.days_remaining)}</Badge></Td>
                  </tr>
                ))}
              </tbody>
            </TableWrap>
          )}
        </section>
      </div>
    </div>
  );
}
