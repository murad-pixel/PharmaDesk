import { redirect } from "next/navigation";
import { getServerSessionUser } from "@/server/middleware/auth";
import { MedicinesImport } from "@/features/medicines/medicines-import";

export default async function ImportMedicinesPage() {
  const user = await getServerSessionUser();
  if (!user) redirect("/login");
  if (user.role === "CASHIER") redirect("/403");

  return <MedicinesImport />;
}
