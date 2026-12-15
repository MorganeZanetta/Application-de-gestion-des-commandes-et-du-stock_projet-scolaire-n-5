import "./KitchenPage.css";
import { OrderQueue } from "../components/kitchen/OrderQueue";

export function KitchenPage() {
  return (
    <main className="kitchen-page">
      <OrderQueue />
    </main>
  );
}

export default KitchenPage;
