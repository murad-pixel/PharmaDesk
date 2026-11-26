import { redirect } from "next/navigation";
import { getEnv } from "@/lib/env";
import { getServerSessionUser } from "@/server/middleware/auth";
import { AppShell } from "@/components/layout/app-shell";

export const dynamic = "force-dynamic";

export default async function AuthenticatedLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await getServerSessionUser();
  if (!user) {
    redirect("/login");
  }

  return (
    <AppShell
      user={{
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        isDemo: user.isDemo,
      }}
      demoMode={getEnv().DEMO_MODE}
    >
      {children}
    </AppShell>
  );
}
