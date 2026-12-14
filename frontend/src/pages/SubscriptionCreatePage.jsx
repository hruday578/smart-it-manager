import { Link, useNavigate } from "react-router-dom";
import { api } from "../api.js";
import SubscriptionForm, { emptySubscription, subscriptionPayload } from "../components/SubscriptionForm.jsx";
import { useToast } from "../components/Toast.jsx";
import { Card, PageHeader } from "../components/ui.jsx";

export default function SubscriptionCreatePage() {
  const navigate = useNavigate();
  const toast = useToast();

  async function create(values) {
    const sub = await api.subscriptions.create(subscriptionPayload(values));
    toast.success(`Subscription "${sub.subscription_name}" was created.`);
    navigate(`/subscriptions/${sub.id}`);
  }

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title="Add subscription" subtitle="Track a recurring software, cloud or service cost.">
        <Link to="/subscriptions" className="text-sm text-indigo-600 hover:underline">Back to subscriptions</Link>
      </PageHeader>
      <Card>
        <SubscriptionForm initial={emptySubscription} submitLabel="Create subscription" onSubmit={create} onCancel={() => navigate("/subscriptions")} />
      </Card>
    </div>
  );
}
