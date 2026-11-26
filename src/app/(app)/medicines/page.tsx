import { redirect } from "next/navigation";
import { getServerSessionUser } from "@/server/middleware/auth";
import { MedicinesList } from "@/features/medicines/medicines-list";

export default async function MedicinesPage() {
  const user = await getServerSessionUser();
  if (!user) redirect("/login");
  return <MedicinesList userRole={user.role} />;
}
