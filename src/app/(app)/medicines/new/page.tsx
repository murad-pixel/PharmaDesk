import { redirect } from "next/navigation";
import { getServerSessionUser } from "@/server/middleware/auth";
import { MedicineForm } from "@/features/medicines/medicine-form";

export default async function NewMedicinePage() {
  const user = await getServerSessionUser();
  if (!user) redirect("/login");
  if (user.role === "CASHIER") redirect("/403");

  return (
    <div className="space-y-4">
      <MedicineForm />
    </div>
  );
}
