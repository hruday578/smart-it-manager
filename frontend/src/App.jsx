import { Link, Route, Routes } from "react-router-dom";
import Layout from "./components/Layout.jsx";
import { EmptyState } from "./components/ui.jsx";
import Dashboard from "./pages/Dashboard.jsx";
import EmployeesPage from "./pages/EmployeesPage.jsx";
import AssetsPage from "./pages/AssetsPage.jsx";
import AssetCreatePage from "./pages/AssetCreatePage.jsx";
import AssetDetailPage from "./pages/AssetDetailPage.jsx";
import SubscriptionsPage from "./pages/SubscriptionsPage.jsx";
import SubscriptionCreatePage from "./pages/SubscriptionCreatePage.jsx";
import SubscriptionDetailPage from "./pages/SubscriptionDetailPage.jsx";

export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Dashboard />} />
        <Route path="assets" element={<AssetsPage />} />
        <Route path="assets/new" element={<AssetCreatePage />} />
        <Route path="assets/:id" element={<AssetDetailPage />} />
        <Route path="subscriptions" element={<SubscriptionsPage />} />
        <Route path="subscriptions/new" element={<SubscriptionCreatePage />} />
        <Route path="subscriptions/:id" element={<SubscriptionDetailPage />} />
        <Route path="employees" element={<EmployeesPage />} />
        <Route
          path="*"
          element={
            <EmptyState
              title="Page not found"
              message="The page you are looking for does not exist."
              action={<Link to="/" className="text-indigo-600 underline">Go to dashboard</Link>}
            />
          }
        />
      </Route>
    </Routes>
  );
}
