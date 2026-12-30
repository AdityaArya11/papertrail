import { Link, Route, Routes, useParams } from 'react-router-dom';
import { CustomerOrderRequest } from '@/components/customer-order-request';
import { CustomerTracking } from '@/components/customer-tracking';
import { OperationsDashboard } from '@/components/operations-dashboard';
import { OrderDetailView } from '@/components/order-detail-view';

function OrderDetailRoute() {
  const { id } = useParams<{ id: string }>();
  return <OrderDetailView orderId={id ?? ''} />;
}

function NotFoundRoute() {
  return (
    <main className="bg-background flex min-h-screen flex-col items-center justify-center gap-3 p-6 text-center">
      <h1 className="text-2xl font-semibold text-slate-900 dark:text-neutral-100">
        Page not found
      </h1>
      <p className="text-sm text-slate-600 dark:text-neutral-400">
        The page you requested does not exist.
      </p>
      <Link
        to="/"
        className="mt-2 inline-flex h-9 items-center rounded-md border bg-white px-4 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-200 dark:hover:bg-neutral-900"
      >
        Back to Dashboard
      </Link>
    </main>
  );
}

export function App() {
  return (
    <Routes>
      <Route path="/" element={<OperationsDashboard />} />
      <Route path="/orders/:id" element={<OrderDetailRoute />} />
      <Route path="/tracking" element={<CustomerTracking />} />
      <Route path="/request" element={<CustomerOrderRequest />} />
      <Route path="*" element={<NotFoundRoute />} />
    </Routes>
  );
}
