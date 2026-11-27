import { getServerSessionUser } from "@/server/middleware/auth";
import { DashboardView } from "@/features/dashboard/dashboard-view";

export default async function DashboardPage() {
  const user = await getServerSessionUser();
  return (
    <DashboardView
      userName={user?.name ?? "Staff"}
      userRole={user?.role ?? "CASHIER"}
    />
  );
}
