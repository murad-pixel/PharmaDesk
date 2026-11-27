import { getServerSessionUser } from "@/server/middleware/auth";
import { PosTerminal } from "@/features/pos/pos-terminal";

export default async function PosPage() {
  const user = await getServerSessionUser();
  return <PosTerminal userRole={user?.role ?? "CASHIER"} />;
}
