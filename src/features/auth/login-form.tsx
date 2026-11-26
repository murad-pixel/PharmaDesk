"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { apiFetch, ApiClientError } from "@/lib/api-client";
import { uiStrings } from "@/lib/i18n/en";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";

const loginFormSchema = z.object({
  email: z.string().trim().email("Please enter a valid email address"),
  password: z.string().min(1, "Password is required"),
});

type LoginFormValues = z.infer<typeof loginFormSchema>;

export interface DemoAccountOption {
  role: "ADMIN" | "MANAGER" | "CASHIER";
  label: string;
  email: string;
  password: string;
}

interface LoginFormProps {
  demoAccounts: DemoAccountOption[];
}

export function LoginForm({ demoAccounts }: LoginFormProps) {
  const router = useRouter();
  const [serverError, setServerError] = React.useState<string | null>(null);
  const [pendingDemoRole, setPendingDemoRole] = React.useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginFormSchema),
    defaultValues: { email: "", password: "" },
  });

  async function submitCredentials(values: LoginFormValues) {
    setServerError(null);
    try {
      const res = await apiFetch<{
        data: { id: string; name: string; role: "ADMIN" | "MANAGER" | "CASHIER" };
      }>("/api/v1/auth/login", {
        method: "POST",
        body: JSON.stringify(values),
      });
      router.replace(res.data.role === "CASHIER" ? "/pos" : "/dashboard");
      router.refresh();
    } catch (err) {
      if (err instanceof ApiClientError) {
        setServerError(err.message);
      } else {
        setServerError(uiStrings.errors.generic);
      }
    }
  }

  async function handleDemoLogin(account: DemoAccountOption) {
    setPendingDemoRole(account.role);
    try {
      await submitCredentials({
        email: account.email,
        password: account.password,
      });
    } finally {
      setPendingDemoRole(null);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 p-4">
      <div className="w-full max-w-md space-y-4">
        <Card>
          <CardHeader className="space-y-1">
            <CardTitle className="text-2xl text-teal-800">
              {uiStrings.auth.title}
            </CardTitle>
            <p className="text-sm text-slate-600">{uiStrings.app.tagline}</p>
          </CardHeader>
          <CardContent>
            <form
              onSubmit={handleSubmit(submitCredentials)}
              className="space-y-4"
              noValidate
            >
              {serverError ? (
                <div
                  role="alert"
                  className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800"
                >
                  {serverError}
                </div>
              ) : null}

              <div className="space-y-1.5">
                <Label htmlFor="email">{uiStrings.auth.emailLabel}</Label>
                <Input
                  id="email"
                  type="email"
                  autoComplete="email"
                  placeholder="name@pharmacy.com"
                  {...register("email")}
                />
                {errors.email ? (
                  <p className="text-xs text-red-600">{errors.email.message}</p>
                ) : null}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="password">{uiStrings.auth.passwordLabel}</Label>
                <Input
                  id="password"
                  type="password"
                  autoComplete="current-password"
                  placeholder="••••••••••"
                  {...register("password")}
                />
                {errors.password ? (
                  <p className="text-xs text-red-600">
                    {errors.password.message}
                  </p>
                ) : null}
              </div>

              <Button
                type="submit"
                className="w-full"
                disabled={isSubmitting || pendingDemoRole !== null}
              >
                {isSubmitting ? uiStrings.auth.signingIn : uiStrings.auth.signIn}
              </Button>
            </form>
          </CardContent>
        </Card>

        {demoAccounts.length > 0 ? (
          <Card className="border-amber-200 bg-amber-50/40">
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between">
                <CardTitle className="text-base">
                  {uiStrings.auth.tryDemoTitle}
                </CardTitle>
                <Badge variant="warning">DEMO_MODE</Badge>
              </div>
              <p className="text-xs text-slate-600">
                {uiStrings.auth.tryDemoSubtitle}
              </p>
            </CardHeader>
            <CardContent className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              {demoAccounts.map((acc) => (
                <Button
                  key={acc.role}
                  type="button"
                  variant="outline"
                  onClick={() => handleDemoLogin(acc)}
                  disabled={isSubmitting || pendingDemoRole !== null}
                  className="w-full"
                >
                  {pendingDemoRole === acc.role ? "..." : acc.label}
                </Button>
              ))}
            </CardContent>
          </Card>
        ) : null}
      </div>
    </div>
  );
}
