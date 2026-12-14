import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { api } from "../api.js";
import { ASSET_CATEGORIES, ASSET_STATUSES } from "../components/AssetForm.jsx";
import { Badge, Button, EmptyState, ErrorBox, FilterBar, PageHeader, Select, Spinner, StatusBadge, TableWrap, Td, Th } from "../components/ui.jsx";
import { Input } from "../components/ui.jsx";
import { daysUntil, formatDate, formatINR } from "../format.js";
import { useDebounced, useFetch } from "../hooks.js";

const SORTS = [
  { label: "Asset ID (A to Z)", sort_by: "asset_code", order: "asc" },
  { label: "Purchase price: low to high", sort_by: "purchase_price", order: "asc" },
  { label: "Purchase price: high to low", sort_by: "purchase_price", order: "desc" },
  { label: "Purchase date: newest first", sort_by: "purchase_date", order: "desc" },
  { label: "Purchase date: oldest first", sort_by: "purchase_date", order: "asc" },
  { label: "Warranty expiry: soonest first", sort_by: "warranty_expiry_date", order: "asc" },
];

function WarrantyCell({ asset }) {
  const days = daysUntil(asset.warranty_expiry_date);
  return (
    <div>
      {formatDate(asset.warranty_expiry_date)}
      {asset.asset_status !== "Retired" && days >= 0 && days <= 30 && <div><Badge tone="amber">Expires in {days}d</Badge></div>}
      {asset.asset_status !== "Retired" && days < 0 && <div><Badge tone="red">Expired</Badge></div>}
    </div>
  );
}

export default function AssetsPage() {
  const navigate = useNavigate();
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [status, setStatus] = useState("");
  const [employee, setEmployee] = useState("");
  const [sortIndex, setSortIndex] = useState(0);
  const q = useDebounced(search);
  const sort = SORTS[sortIndex];

  const employees = useFetch(() => api.employees.list(), []);
  const { data, loading, error, reload } = useFetch(
    () => api.assets.list({ search: q, category, status, assigned_employee_id: employee, sort_by: sort.sort_by, order: sort.order }),
    [q, category, status, employee, sortIndex]
  );

  const hasFilters = search || category || status || employee;
  const clear = () => { setSearch(""); setCategory(""); setStatus(""); setEmployee(""); };

  return (
    <div>
      <PageHeader title="IT Assets" subtitle="Company-owned devices and equipment.">
        <Link to="/assets/new"><Button>+ Add asset</Button></Link>
      </PageHeader>

      <FilterBar>
        <Input label="Search" placeholder="Name, asset ID or serial number" value={search} onChange={(e) => setSearch(e.target.value)} />
        <Select label="Category" placeholder="All categories" options={ASSET_CATEGORIES} value={category} onChange={(e) => setCategory(e.target.value)} />
        <Select label="Status" placeholder="All statuses" options={ASSET_STATUSES} value={status} onChange={(e) => setStatus(e.target.value)} />
        <Select
          label="Assigned employee" placeholder="Anyone"
          options={(employees.data?.items || []).map((e) => ({ value: String(e.id), label: e.employee_name }))}
          value={employee} onChange={(e) => setEmployee(e.target.value)}
        />
        <Select label="Sort by" options={SORTS.map((s, i) => ({ value: String(i), label: s.label }))} value={String(sortIndex)} onChange={(e) => setSortIndex(Number(e.target.value))} />
        {hasFilters && <div className="flex items-end"><Button variant="secondary" onClick={clear}>Clear filters</Button></div>}
      </FilterBar>

      {loading && !data ? <Spinner label="Loading assets..." /> : error ? <ErrorBox error={error} onRetry={reload} /> : data.items.length === 0 ? (
        <EmptyState
          title={hasFilters ? "No assets match your filters" : "No assets yet"}
          message={hasFilters ? "Try changing or clearing the filters." : "Add your first IT asset to get started."}
          action={hasFilters ? <Button variant="secondary" onClick={clear}>Clear filters</Button> : <Link to="/assets/new"><Button>+ Add asset</Button></Link>}
        />
      ) : (
        <>
          <p className="mb-2 text-sm text-slate-500">{data.count} asset{data.count === 1 ? "" : "s"}{loading ? " (updating...)" : ""}</p>
          <TableWrap>
            <thead>
              <tr><Th>Asset ID</Th><Th>Name</Th><Th>Category</Th><Th>Brand</Th><Th className="text-right">Purchase price</Th><Th>Assigned to</Th><Th>Warranty expiry</Th><Th>Status</Th></tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.items.map((a) => (
                <tr key={a.id} className="cursor-pointer hover:bg-slate-50" onClick={() => navigate(`/assets/${a.id}`)}>
                  <Td className="font-medium text-indigo-600"><Link to={`/assets/${a.id}`} onClick={(e) => e.stopPropagation()}>{a.asset_code}</Link></Td>
                  <Td>{a.asset_name}</Td>
                  <Td>{a.asset_category}</Td>
                  <Td>{a.brand}</Td>
                  <Td className="text-right">{formatINR(a.purchase_price)}</Td>
                  <Td>{a.assigned_employee ? a.assigned_employee.employee_name : <span className="text-slate-400">Unassigned</span>}</Td>
                  <Td><WarrantyCell asset={a} /></Td>
                  <Td><StatusBadge status={a.asset_status} /></Td>
                </tr>
              ))}
            </tbody>
          </TableWrap>
        </>
      )}
    </div>
  );
}
