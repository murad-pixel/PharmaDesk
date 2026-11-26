import { redirect } from "next/navigation";
import { getEnv } from "@/lib/env";
import { getServerSessionUser } from "@/server/middleware/auth";
import { uiStrings } from "@/lib/i18n/en";
import {
  LoginForm,
  type DemoAccountOption,
} from "@/features/auth/login-form";

export const dynamic = "force-dynamic";

export default async function LoginPage() {
  const user = await getServerSessionUser();
  if (user) {
    redirect(user.role === "CASHIER" ? "/pos" : "/dashboard");
  }

  const env = getEnv();
  const demoAccounts: DemoAccountOption[] = env.DEMO_MODE
    ? [
        {
          role: "ADMIN",
          label: uiStrings.auth.roles.ADMIN,
          email: "admin@demo.com",
          password: "AdminDemo#2026",
        },
        {
          role: "MANAGER",
          label: uiStrings.auth.roles.MANAGER,
          email: "manager@demo.com",
          password: "ManagerDemo#2026",
        },
        {
          role: "CASHIER",
          label: uiStrings.auth.roles.CASHIER,
          email: "cashier@demo.com",
          password: "CashierDemo#2026",
        },
      ]
    : [];

  return <LoginForm demoAccounts={demoAccounts} />;
}
