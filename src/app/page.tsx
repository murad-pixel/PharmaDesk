import Link from "next/link";
import { uiStrings } from "@/lib/i18n/en";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { buttonVariants } from "@/components/ui/button";

export default function HomePage() {
  return (
    <main className="flex min-h-screen items-center justify-center p-6">
      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle>{uiStrings.app.name}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="text-sm text-slate-600">{uiStrings.app.tagline}</p>
          <p className="rounded-md border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
            {uiStrings.app.demoNotice}
          </p>
          <Link href="/login" className={buttonVariants({ className: "w-full" })}>
            {uiStrings.auth.signIn}
          </Link>
        </CardContent>
      </Card>
    </main>
  );
}
