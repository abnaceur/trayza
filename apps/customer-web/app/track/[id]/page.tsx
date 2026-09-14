import OrderTracker from "../../../components/order-tracker";
export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <OrderTracker id={id} />;
}
