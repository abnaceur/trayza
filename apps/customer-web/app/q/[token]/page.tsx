import GuestOrdering from "../../../components/guest-ordering";
export default async function Page({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  return <GuestOrdering token={token} />;
}
