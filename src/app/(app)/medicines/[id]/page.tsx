import { notFound, redirect } from "next/navigation";
import { getServerSessionUser } from "@/server/middleware/auth";
import { getMedicineDetail } from "@/server/modules/medicines/medicines.service";
import { MedicineForm } from "@/features/medicines/medicine-form";

export default async function EditMedicinePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await getServerSessionUser();
  if (!user) redirect("/login");
  if (user.role === "CASHIER") redirect("/403");

  const { id } = await params;
  const detail = await getMedicineDetail(user, id).catch(() => null);
  if (!detail) notFound();

  return (
    <div className="space-y-4">
      <MedicineForm
        initial={{
          id: detail.id,
          brandName: detail.brandName,
          genericName: detail.genericName,
          manufacturer: detail.manufacturer,
          categoryId: detail.categoryId,
          strength: detail.strength,
          dosageForm: detail.dosageForm,
          barcode: detail.barcode,
          packSize: detail.packSize,
          reorderLevel: detail.reorderLevel,
          isControlled: detail.isControlled,
          isActive: detail.isActive,
        }}
      />
    </div>
  );
}
