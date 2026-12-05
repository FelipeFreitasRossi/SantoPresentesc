import { Layout } from "./components/Layout";
import { Button, Loading } from "./components/ui";
import { AuthProvider, useAuth } from "./lib/auth";
import { FeedbackProvider } from "./lib/feedback";
import { RealtimeProvider } from "./lib/realtime";
import { match, navigate, RouterProvider, useLocation } from "./lib/router";
import Categories from "./pages/Categories";
import Coupons from "./pages/Coupons";
import Customers from "./pages/Customers";
import Dashboard from "./pages/Dashboard";
import Login from "./pages/Login";
import OrderDetail from "./pages/OrderDetail";
import Orders from "./pages/Orders";
import ProductEdit from "./pages/ProductEdit";
import Products from "./pages/Products";

function Routes() {
  const { path } = useLocation();
  let m: Record<string, string> | null;
  if (path === "/") return <Dashboard />;
  if (path === "/pedidos") return <Orders />;
  if ((m = match("/pedidos/:id", path))) return <OrderDetail key={m.id} id={m.id} />;
  if (path === "/produtos") return <Products />;
  if ((m = match("/produtos/:id", path))) return <ProductEdit key={m.id} id={m.id} />;
  if (path === "/categorias") return <Categories />;
  if (path === "/cupons") return <Coupons />;
  if (path === "/clientes") return <Customers />;
  return (
    <div className="empty" style={{ marginTop: 60 }}>
      <strong>Página não encontrada</strong>
      <Button variant="outline" onClick={() => navigate("/")}>
        Ir para a visão geral
      </Button>
    </div>
  );
}

function Gate() {
  const { user, ready } = useAuth();
  if (!ready) {
    return (
      <div className="boot">
        <img src="/logo.png" alt="SantoPresentesc" />
        <Loading text="Abrindo o painel…" />
      </div>
    );
  }
  if (!user) return <Login />;
  return (
    <Layout>
      <Routes />
    </Layout>
  );
}

export default function App() {
  return (
    <RouterProvider>
      <FeedbackProvider>
        <AuthProvider>
          <RealtimeProvider>
            <Gate />
          </RealtimeProvider>
        </AuthProvider>
      </FeedbackProvider>
    </RouterProvider>
  );
}
