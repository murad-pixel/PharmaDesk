import { getServerSessionUser } from "@/server/middleware/auth";
import { SalesHistory } from "@/features/sales/sales-history";

export default async function SalesPage() {
  const user = await getServerSessionUser();
  return <SalesHistory userRole={user?.role ?? "CASHIER"} />;
}
