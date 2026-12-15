/* ============================================================================
   NOM DU COMPOSANT : ServiceContainer
   FICHIER : ServiceContainer.tsx
   Rôle : Gère l'espace salle / service avec polling, typage strict et clés sécurisées.
============================================================================ */

import { useEffect, useState } from "react";
import { useToast } from "../../context/ToastContext";
import "../../pages/ServicePage.css";

interface OrderItem {
  id: string;
  name: string;
  quantity: number;
  selectedCuisson: string;
  category_id: number;
}

interface Order {
  id: string;
  number?: string;
  table_id?: number | string;
  status: string;
  items?: OrderItem[];
  total_amount: number;
}

export function ServiceContainer() {
  const { showToast } = useToast();
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchServiceOrders = async () => {
    try {
      const res = await fetch("http://localhost:3001/order");
      const data = (await res.json()) as Order[];
      const readyOrders = data.filter((order) => order.status === "prete");
      setOrders(readyOrders);
      setLoading(false);
    } catch (err) {
      console.error(
        "Erreur lors de la récupération des commandes du service :",
        err,
      );
      showToast("Erreur de connexion avec le serveur des commandes.", "error");
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchServiceOrders();
    const interval = setInterval(fetchServiceOrders, 3000);
    return () => clearInterval(interval);
  }, []);

  const handleMarkAsServed = async (orderId: string) => {
    try {
      const response = await fetch(`http://localhost:3001/order/${orderId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "servie" }),
      });

      if (response.ok) {
        setOrders((prev) => prev.filter((o) => o.id !== orderId));
        showToast("Commande déclarée comme servie avec succès ! 🍽️", "success");
      }
    } catch (err) {
      console.error(
        "Erreur lors de la mise à jour de la commande en service :",
        err,
      );
      showToast(
        "Impossible de mettre à jour le statut de la commande.",
        "error",
      );
    }
  };

  if (loading) {
    return (
      <div className="loading-message">Chargement de l'espace service...</div>
    );
  }

  return (
    <div className="service-container">
      <h1>🛎️ Espace Service & Salle</h1>

      {orders.length === 0 ? (
        <p className="empty-message">
          Aucune commande prête en cuisine pour le moment.
        </p>
      ) : (
        <div className="service-grid">
          {orders.map((order) => {
            const items = order.items || [];
            const displayNumber = order.id;

            return (
              <div key={order.id} className="service-card">
                <div className="service-card-header">
                  <h3>Commande #{displayNumber}</h3>
                  <span className="table-badge">
                    Table {order.table_id || "N/A"}
                  </span>
                </div>

                <ul className="service-items-list">
                  {items.map((item, idx) => (
                    // Clé sécurisée combinant l'ID de commande et l'ID de l'item ou l'index
                    <li
                      key={`${order.id}-service-item-${item.id || idx}`}
                      className="service-item-row"
                    >
                      <span className="item-name">
                        <strong>{item.name}</strong> (x{item.quantity})
                      </span>
                      {item.selectedCuisson &&
                        item.selectedCuisson !== "aucune" && (
                          <span className="item-cuisson">
                            Cuisson : [{item.selectedCuisson}]
                          </span>
                        )}
                    </li>
                  ))}
                </ul>

                <div className="service-card-actions">
                  <button
                    onClick={() => handleMarkAsServed(order.id)}
                    className="service-action-btn serve-btn"
                  >
                    🍽️ Commande servie
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default ServiceContainer;
