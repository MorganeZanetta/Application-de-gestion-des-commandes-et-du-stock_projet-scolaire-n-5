/* ============================================================================
   NOM DU COMPOSANT : KitchenContainer
   FICHIER : KitchenContainer.tsx
   Rôle : Gère l'écran cuisine et salle dans son intégralité :
- Récupère et met à jour en temps réel (via polling) les commandes actives.
- Gère le cycle de vie séquentiel (en_cours -> en_preparation -> prete -> servie).
- Déclenche la décrémentation du stock des ingrédients au lancement de la cuisson.
- Maintient une synchronisation stricte des états locaux et des identifiants.
- Zéro style en ligne : respect exclusif de la feuille de style externe.
============================================================================ */

import { useEffect, useState } from "react";
import { KitchenOrderCard } from "./KitchenOrderCard";
import { decrementStockForOrder } from "./KitchenStock";
import "../../pages/KitchenPage.css";

// Interface représentant un article individuel dans une commande
export interface OrderItem {
  id: string | number; // Identifiant du plat dans la table `course`
  name: string;
  quantity: number; // Quantité commandée pour ce plat
  selectedCuisson: string;
  category_id: number;
  itemStatus?: "en_preparation" | "servi";
}

// Interface représentant une commande globale (ticket KOT)
export interface Order {
  id: string | number;
  team_id?: string;
  table_id?: number | string;
  status: string; // "en_cours" | "en_preparation" | "prete" | "servie" | "payée" | "annulee"
  stock_decremented?: boolean; // Évite de décrémenter deux fois le stock pour la même commande
  items: OrderItem[];
  user_ids?: string[];
  created_at?: string;
}

export function KitchenContainer() {
  // États locaux du composant
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState<boolean>(true);

  // Dictionnaire mémorisant si chaque plat individuel est coché comme prêt (Clé : "orderId-itemIndex")
  const [dishesReadyState, setDishesReadyState] = useState<{
    [key: string]: boolean;
  }>({});

  // Chargement et polling automatique des commandes depuis l'API (toutes les 3 secondes)
  useEffect(() => {
    const fetchOrders = async () => {
      try {
        const res = await fetch("http://localhost:3001/order");
        if (res.ok) {
          const data: Order[] = await res.json();
          // Exclut les commandes totalement payées ou annulées de l'affichage cuisine
          const activeOrders = data.filter(
            (order) => order.status !== "payée" && order.status !== "annulee",
          );
          setOrders(activeOrders);
        }
      } catch (err) {
        console.error(
          "Erreur lors de la récupération des commandes cuisine :",
          err,
        );
      } finally {
        setLoading(false);
      }
    };

    fetchOrders();
    const interval = setInterval(fetchOrders, 3000);
    return () => clearInterval(interval);
  }, []);

  // Gestion du cochage individuel d'un plat spécifique sur la carte
  const handleDishStatusChange = (
    orderId: string,
    itemIndex: number,
    isReady: boolean,
  ) => {
    setDishesReadyState((prev) => ({
      ...prev,
      [`${orderId}-${itemIndex}`]: isReady,
    }));
  };

  // ---------------------------------------------------------------------
  // TRANSITIONS DE STATUTS (API PATCH & MISE À JOUR INSTANTANÉE)
  // ---------------------------------------------------------------------

  // 1. Lancer la cuisson : Fait passer le statut de "en_cours" à "en_preparation"
  //    et déclenche la décrémentation du stock des ingrédients associés.
  const handleStartCooking = async (orderId: string) => {
    const targetOrder = orders.find(
      (ord) => String(ord.id) === String(orderId),
    );
    if (!targetOrder) return;
    if (
      targetOrder.status === "en_preparation" ||
      targetOrder.stock_decremented
    ) {
      return;
    }

    try {
      // Met à jour le statut de la commande côté serveur vers "en_preparation"
      const response = await fetch(`http://localhost:3001/order/${orderId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "en_preparation" }),
      });

      if (response.ok) {
        // Met à jour le statut local immédiatement dès que le `PATCH` du statut a réussi
        setOrders((prevOrders) =>
          prevOrders.map((ord) =>
            String(ord.id) === String(orderId)
              ? { ...ord, status: "en_preparation" }
              : ord,
          ),
        );

        // Décrémente le stock dans un bloc dédié pour isoler d'éventuelles erreurs réseau
        // liées à l'enchaînement des requêtes sur `json-server`
        try {
          await decrementStockForOrder(targetOrder);
          setOrders((prevOrders) =>
            prevOrders.map((ord) =>
              String(ord.id) === String(orderId)
                ? { ...ord, stock_decremented: true }
                : ord,
            ),
          );
        } catch (stockErr) {
          console.error(
            "Erreur lors de la décrémentation du stock :",
            stockErr,
          );
        }
      }
    } catch (err) {
      console.error("Erreur lors du lancement de la cuisson :", err);
    }
  };

  // 2. Marquer comme prêt : Fait passer le statut de "en_preparation" à "prete"
  const handleSendOrder = async (orderId: string) => {
    console.log(
      "🚀 Tentative de passage au statut 'prete' pour l'ordre ID :",
      orderId,
    );

    try {
      const response = await fetch(`http://localhost:3001/order/${orderId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "prete" }),
      });

      console.log("📥 Réponse serveur - Statut HTTP :", response.status);

      if (!response.ok) {
        throw new Error(`Erreur HTTP ! statut : ${response.status}`);
      }

      const updatedOrder = await response.json();
      console.log(
        "✅ Commande mise à jour avec succès sur le serveur :",
        updatedOrder,
      );

      setOrders((prevOrders) =>
        prevOrders.map((ord) =>
          String(ord.id) === String(orderId)
            ? { ...ord, status: "prete" }
            : ord,
        ),
      );
    } catch (err) {
      console.error("❌ Erreur lors du passage au statut prêt :", err);
      alert(
        "Impossible de valider la commande comme prête. Vérifiez la console (F12).",
      );
    }
  };

  // 3. Marquer comme servi : Fait passer le statut de "prete" à "servie"
  const handleMarkAsServed = async (orderId: string) => {
    try {
      const response = await fetch(`http://localhost:3001/order/${orderId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "servie" }),
      });

      if (response.ok) {
        setOrders((prevOrders) =>
          prevOrders.map((ord) =>
            String(ord.id) === String(orderId)
              ? { ...ord, status: "servie" }
              : ord,
          ),
        );
      }
    } catch (err) {
      console.error("Erreur lors du passage au statut servi :", err);
    }
  };

  // Affichage du loader pendant le chargement initial
  if (loading) {
    return (
      <div className="kitchen-container">
        <p className="loading-message">
          Chargement des commandes en cuisine...
        </p>
      </div>
    );
  }

  // Rendu principal de l'écran cuisine
  return (
    <div className="kitchen-container">
      <h1>👨‍🍳 Écran Cuisine & Service</h1>

      {orders.length === 0 ? (
        <p className="empty-message">
          Aucune commande en cours pour le moment.
        </p>
      ) : (
        <div className="kitchen-grid">
          {orders.map((order, index) => {
            // Normalisation de l'affichage du numéro de commande sur 3 chiffres (ex: "001", "002")
            const rawIdString = String(order.id || index + 1);
            const displayNumber =
              rawIdString.length >= 3
                ? rawIdString
                : rawIdString.padStart(3, "0");

            return (
              <KitchenOrderCard
                key={order.id}
                orderId={String(order.id)}
                displayNumber={displayNumber}
                tableId={order.table_id}
                status={order.status}
                items={order.items}
                dishesReadyState={dishesReadyState}
                onDishStatusChange={(itemIndex, isReady) =>
                  handleDishStatusChange(String(order.id), itemIndex, isReady)
                }
                onStartCooking={handleStartCooking}
                onSendOrder={handleSendOrder}
                onMarkAsServed={handleMarkAsServed}
              />
            );
          })}
        </div>
      )}
    </div>
  );
}

export default KitchenContainer;
