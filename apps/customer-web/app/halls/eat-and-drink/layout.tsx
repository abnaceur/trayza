import { DiningExperience } from "../reem-mall/dining-experience";

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <DiningExperience venueId="hall_eat_and_drink" hallName="Eat & Drink">
      {children}
    </DiningExperience>
  );
}
