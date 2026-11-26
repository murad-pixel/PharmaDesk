import { redirect } from "next/navigation";
import { getEnv } from "@/lib/env";
import { getServerSessionUser } from "@/server/middleware/auth";
import { UsersManager } from "@/features/users/users-manager";

export default async function AdminUsersPage() {
  const user = await getServerSessionUser();
  if (!user) {
    redirect("/login");
  }
  if (user.role !== "ADMIN") {
    redirect("/403");
  }

  return (
    <UsersManager
      currentUserId={user.id}
      demoRestricted={getEnv().DEMO_MODE && user.isDemo}
    />
  );
}
