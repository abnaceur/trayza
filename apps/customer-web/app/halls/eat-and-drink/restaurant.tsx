import { notFound } from "next/navigation";
import { RestaurantMenu } from "../reem-mall/restaurant-browser";
import { loadHallCatalog } from "../catalog-loader";
import { eatAndDrinkPresentation } from "./presentation";
import styles from "./restaurant.module.css";
export async function EatAndDrinkRestaurant() {
  const [restaurant] = await loadHallCatalog(
    "hall_eat_and_drink",
    "",
    [],
    "hv_eat_and_drink",
  );
  if (!restaurant) notFound();
  // Unreadable source entries stay in the staff review queue.
  restaurant.items = restaurant.items.filter((item) => "id" in item);
  return (
    <div className={styles.page}>
      <RestaurantMenu
        presentation={eatAndDrinkPresentation}
        restaurant={restaurant}
      />
      <aside className={styles.contact} aria-label="Restaurant information">
        <p>
          <strong>Eat &amp; Drink · كل واشرب</strong>
          <br />
          Mangrove Place, opposite Sky Tower, Al Reem Island, Abu Dhabi
        </p>
        <nav aria-label="Contact Eat and Drink">
          <a href="tel:+97126669446">02 666 9446</a>
          <a href="tel:+97126669466">02 666 9466</a>
          <a href="tel:+971500000000">056 322 8125</a>
          <a
            href={eatAndDrinkPresentation.directoryUrl}
            target="_blank"
            rel="noreferrer"
          >
            Directions ↗
          </a>
          <a href="https://eatanddrink.ae/" target="_blank" rel="noreferrer">
            Website ↗
          </a>
          <a href="/menus/eat-and-drink.pdf" target="_blank" rel="noreferrer">
            Original menu PDF ↗
          </a>
        </nav>
        <p className={styles.note}>
          Prices include VAT. Pictures are illustrative; presentation may vary.
        </p>
        <p className={styles.note}>
          Listed hours:{" "}
          <a
            href="https://www.zomato.com/abudhabi/eat-drink-restaurant-al-reem-island"
            target="_blank"
            rel="noreferrer"
          >
            7am–1am ↗
          </a>
        </p>
      </aside>
    </div>
  );
}
