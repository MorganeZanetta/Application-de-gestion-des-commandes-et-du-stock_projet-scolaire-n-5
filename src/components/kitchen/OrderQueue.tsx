/* ============================================================================
   NOM DU COMPOSANT : OrderQueue
   FICHIER : OrderQueue.tsx
   
   DESCRIPTION & RÔLE :
- Gère la file d'attente globale des commandes en cuisine.
- Interroge régulièrement l'API (polling toutes les 3 secondes) pour récupérer 
     uniquement les commandes actives (statut "en_cours" ou "en_preparation").
- Gère les transitions d'état séquentielles :
  1. Lancement de la cuisson (passage de "en_cours" à "en_preparation") et décrémentation du stock.
  2. Envoi en salle (passage de "en_preparation" à "prete").
- Transmet toutes les props et fonctions nécessaires au composant KitchenOrderCard.
- Respect strict du TypeScript (zéro any) et des feuilles de style externes.
============================================================================ */

import { useEffect, useState } from "react";
import KitchenOrderCard from "./KitchenOrderCard";
import { decrementStockForOrder } from "./KitchenStock";
import { useToast } from "../../context/ToastContext"; // Hook personnalisé pour les notifications Toast
import "../../pages/KitchenPage.css";

// --- INTERFACES TYPESCRIPT STRICTES ---

/**
 * Représente un article individuel commandé (plat, quantité, cuisson, etc.).
 */
interface OrderItem {
  id: string | number;
  name: string;
  quantity: number;
  selectedCuisson: string;
  category_id: number;
  itemStatus?: "en_preparation" | "servi";
}

/**
 * Représente une commande globale passée par une table.
 */
interface Order {
  id: string;
  table_id?: number | string;
  status: string; // Ex: "en_cours", "en_preparation", "prete"
  stock_decremented?: boolean; // Drapeau serveur empêchant une double décrémentation du stock
  items: OrderItem[];
}

export function OrderQueue() {
  // Récupération de la fonction d'affichage des notifications Toast
  const { showToast } = useToast();

  // ---------------------------------------------------------------------
  // 1. ÉTATS LOCAUX DU COMPOSANT (Hooks useState)
  // ---------------------------------------------------------------------

  // Stocke la liste des commandes actives en cuisine
  const [orders, setOrders] = useState<Order[]>([]);

  // Dictionnaire mémorisant l'état de validation ("coché / prêt") de chaque plat individuel
  // Clé composite sous la forme : "orderId-itemIndex"
  const [dishesReadyState, setDishesReadyState] = useState<{
    [key: string]: boolean;
  }>({});

  // Indicateur de chargement asynchrone pour l'affichage initial
  const [loading, setLoading] = useState<boolean>(true);

  // ---------------------------------------------------------------------
  // 2. CHARGEMENT ET POLLING AUTOMATIQUE DES COMMANDES
  // ---------------------------------------------------------------------
  useEffect(() => {
    const fetchActiveOrders = async () => {
      try {
        // Interrogation du serveur json-server (port 3001)
        const res = await fetch("http://localhost:3001/order");
        if (res.ok) {
          const data: Order[] = await res.json();

          // Filtrage rigoureux : on garde les commandes en attente ("en_cours")
          // ou en cours de préparation ("en_preparation")
          const activeOrders = data.filter(
            (order) =>
              order.status === "en_cours" || order.status === "en_preparation",
          );
          setOrders(activeOrders);
        }
      } catch (err) {
        console.error(
          "Erreur lors de la récupération de la file d'attente cuisine :",
          err,
        );
        showToast(
          "Erreur de connexion avec le serveur des commandes.",
          "error",
        );
      } finally {
        // Désactivation du loader après le premier chargement
        setLoading(false);
      }
    };

    // Premier chargement immédiat au montage
    fetchActiveOrders();

    // Mise en place d'un polling (actualisation en arrière-plan toutes les 3 secondes)
    const interval = setInterval(fetchActiveOrders, 3000);

    // Nettoyage de l'intervalle lors du démontage du composant
    return () => clearInterval(interval);
  }, [showToast]);

  // ---------------------------------------------------------------------
  // 3. GESTION DU CHANGEMENT D'ÉTAT D'UN PLAT (Validation / Coché)
  // ---------------------------------------------------------------------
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
  // 4. ACTIONS MÉTIER : TRANSITIONS DE STATUTS (API PATCH)
  // ---------------------------------------------------------------------

  /**
   * Action 1 : Lance la cuisson d'une commande (passe de "en_cours" à "en_preparation").
   * Déclenche la décrémentation du stock des ingrédients et l'affichage des cases à cocher.
   */
  const handleStartCooking = async (orderId: string) => {
    // Récupère la commande ciblée dans l'état local pour accéder à ses articles (`items`)
    const targetOrder = orders.find((ord) => ord.id === orderId);
    if (!targetOrder) return;
    if (
      targetOrder.status === "en_preparation" ||
      targetOrder.stock_decremented
    ) {
      return;
    }

    try {
      // Étape A : Passe le statut de la commande à "en_preparation" sur le serveur
      const response = await fetch(`http://localhost:3001/order/${orderId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "en_preparation" }),
      });

      if (response.ok) {
        // Étape B : Met à jour l'état local et notifie le succès du lancement de la cuisson
        setOrders((prev) =>
          prev.map((ord) =>
            ord.id === orderId ? { ...ord, status: "en_preparation" } : ord,
          ),
        );
        showToast("Cuisson lancée avec succès ! 🔥", "success");

        // Étape C : Décrémente le stock dans un bloc séparé pour ne pas afficher
        // "Impossible de lancer la cuisson" si une requête de stock échoue
        try {
          await decrementStockForOrder(targetOrder);
          setOrders((prev) =>
            prev.map((ord) =>
              ord.id === orderId ? { ...ord, stock_decremented: true } : ord,
            ),
          );
        } catch (stockErr) {
          console.error(
            "Erreur lors de la décrémentation du stock :",
            stockErr,
          );
          showToast(
            "Cuisson lancée, mais la mise à jour du stock a rencontré une erreur.",
            "error",
          );
        }
      }
    } catch (err) {
      console.error("Erreur lors du lancement de la cuisson :", err);
      showToast("Impossible de lancer la cuisson.", "error");
    }
  };

  /**
   * Action 2 : Marque la commande comme prête (passe de "en_preparation" à "prete").
   * Retire la commande de la file d'attente active de la cuisine.
   */
  const handleSendOrder = async (orderId: string) => {
    try {
      const response = await fetch(`http://localhost:3001/order/${orderId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "prete" }),
      });

      if (response.ok) {
        // Suppression immédiate de la commande de la liste locale
        setOrders((prev) => prev.filter((ord) => ord.id !== orderId));
        showToast("Commande envoyée avec succès en salle ! 🎉", "success");
      }
    } catch (err) {
      console.error("Erreur lors de l'envoi de la commande :", err);
      showToast("Impossible d'envoyer la commande au service.", "error");
    }
  };

  // Optionnel : Gérer le statut "servi" si nécessaire dans ce composant
  const handleMarkAsServed = async (orderId: string) => {
    try {
      await fetch(`http://localhost:3001/order/${orderId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "servie" }),
      });
      setOrders((prev) => prev.filter((ord) => ord.id !== orderId));
    } catch (err) {
      console.error("Erreur lors du marquage comme servi :", err);
    }
  };

  // ---------------------------------------------------------------------
  // 5. RENDU CONDITIONNEL : CHARGEMENT EN COURS (Loader)
  // ---------------------------------------------------------------------
  if (loading) {
    return (
      <p className="loading-message">Chargement de la file d'attente...</p>
    );
  }

  // ---------------------------------------------------------------------
  // 6. RENDU GRAPHIQUE PRINCIPAL (JSX)
  // ---------------------------------------------------------------------
  return (
    <div className="order-queue-container">
      <h1>📋 File d'attente Cuisine</h1>

      {orders.length === 0 ? (
        <p className="empty-message">
          Aucune commande en attente de préparation.
        </p>
      ) : (
        <div className="queue-grid">
          {orders.map((order, index) => (
            <KitchenOrderCard
              key={order.id}
              orderId={order.id}
              displayNumber={String(index + 1)} // Conversion explicite en string pour satisfaire TypeScript
              tableId={order.table_id}
              status={order.status}
              items={order.items}
              dishesReadyState={dishesReadyState}
              onDishStatusChange={(itemIndex, isReady) =>
                handleDishStatusChange(order.id, itemIndex, isReady)
              }
              onStartCooking={handleStartCooking} // Transmission de la fonction de lancement de cuisson
              onSendOrder={handleSendOrder} // Transmission de la fonction de validation finale
              onMarkAsServed={handleMarkAsServed} // Transmission de la fonction de service
            />
          ))}
        </div>
      )}
    </div>
  );
}

export default OrderQueue;
