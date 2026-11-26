import Link from "next/link";
import { uiStrings } from "@/lib/i18n/en";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export default function NotFoundPage() {
  return (
    <main className="flex min-h-screen items-center justify-center p-6">
      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle>{uiStrings.errors.notFoundTitle}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="text-sm text-slate-600">{uiStrings.errors.notFound}</p>
          <Link href="/dashboard" className={buttonVariants()}>
            {uiStrings.common.backToDashboard}
          </Link>
        </CardContent>
      </Card>
    </main>
  );
}
