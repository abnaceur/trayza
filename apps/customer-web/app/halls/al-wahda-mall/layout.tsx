import { DiningExperience } from "../reem-mall/dining-experience";
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <DiningExperience venueId="hall_al_wahda_mall" hallName="Al Wahda Mall">
      {children}
    </DiningExperience>
  );
}
