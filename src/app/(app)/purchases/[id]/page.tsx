import { PurchaseDetail } from "@/features/purchases/purchase-detail";

interface PageProps {
  params: Promise<{ id: string }>;
}

export default async function PurchaseDetailPage({ params }: PageProps) {
  const { id } = await params;
  return <PurchaseDetail purchaseId={id} />;
}
