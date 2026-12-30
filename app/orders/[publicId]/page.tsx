import { OrderDetailClient } from "./order-detail-client";

type Props = { params: Promise<{ publicId: string }> };

export default async function OrderDetailPage({ params }: Props) {
  const { publicId } = await params;
  return (
    <div className="mx-auto max-w-lg px-4 py-8">
      <OrderDetailClient publicId={publicId} />
    </div>
  );
}