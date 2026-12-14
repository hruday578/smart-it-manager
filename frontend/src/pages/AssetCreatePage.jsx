import { Link, useNavigate } from "react-router-dom";
import { api } from "../api.js";
import AssetForm, { assetPayload, emptyAsset } from "../components/AssetForm.jsx";
import { Card, ErrorBox, PageHeader, Spinner } from "../components/ui.jsx";
import { useToast } from "../components/Toast.jsx";
import { useFetch } from "../hooks.js";

export default function AssetCreatePage() {
  const navigate = useNavigate();
  const toast = useToast();
  const employees = useFetch(() => api.employees.list({ status: "Active" }), []);

  async function create(values) {
    const body = assetPayload(values);
    if (values.assigned_employee_id) body.assigned_employee_id = Number(values.assigned_employee_id);
    const asset = await api.assets.create(body);
    toast.success(`Asset ${asset.asset_code} was created.`);
    navigate(`/assets/${asset.id}`);
  }

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title="Add IT asset" subtitle="New assets start with the status Available.">
        <Link to="/assets" className="text-sm text-indigo-600 hover:underline">Back to assets</Link>
      </PageHeader>
      <Card>
        {employees.loading && !employees.data ? <Spinner /> : employees.error ? <ErrorBox error={employees.error} onRetry={employees.reload} /> : (
          <AssetForm initial={emptyAsset} mode="create" employees={employees.data.items} submitLabel="Create asset" onSubmit={create} onCancel={() => navigate("/assets")} />
        )}
      </Card>
    </div>
  );
}
