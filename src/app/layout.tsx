import type { Metadata } from "next";
import "./globals.css";
import { uiStrings } from "@/lib/i18n/en";
import { Providers } from "@/components/providers";

export const metadata: Metadata = {
  title: uiStrings.app.name,
  description: uiStrings.app.tagline,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen antialiased">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
