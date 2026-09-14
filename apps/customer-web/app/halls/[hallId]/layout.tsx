import { DiningExperience } from "../reem-mall/dining-experience";
import { hallPresentation } from "./presentation";
export default async function Layout({ children, params }: { children: React.ReactNode; params: Promise<{ hallId: string }> }) {
  const { hallId } = await params;
  const hall = await hallPresentation(hallId);
  return <DiningExperience key={hallId} venueId={hallId} hallName={hall.name}>{children}</DiningExperience>;
}
