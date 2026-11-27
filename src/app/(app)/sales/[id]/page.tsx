import { InvoiceView } from "@/features/sales/invoice-view";

interface PageProps {
  params: Promise<{ id: string }>;
}

export default async function InvoicePage({ params }: PageProps) {
  const { id } = await params;
  return <InvoiceView saleId={id} />;
}
