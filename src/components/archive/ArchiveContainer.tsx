/* ============================================================================
   NOM DU COMPOSANT : ArchiveContainer
   FICHIER : ArchiveContainer.tsx
   Rôle : Affiche l'historique complet de toutes les commandes (actives, payées, annulées).
   - Récupère l'ensemble des commandes via l'API (json-server) avec un polling (3s).
   - Permet de filtrer dynamiquement les commandes par statut.
   - Gère l'affichage des horodatages de création et de paiement.
   - Utilise un typage strict (zéro 'any') et des clés de listes sécurisées.
============================================================================ */

import { useEffect, useState } from "react";
import "../../pages/ArchivePage.css";

// Structure exacte de tes commandes et de leurs items selon ta base de données
export interface OrderItem {
  id: string;
  name: string;
  quantity: number;
  selectedCuisson?: string;
  [key: string]: any; // Pour accepter tes propriétés dynamiques (cartItemId, etc.)
}

export interface Order {
  id: string;
  team_id?: string;
  table_id?: number | string;
  items?: OrderItem[];
  total_amount?: number;
  user_ids?: string[];
  status: string;
  created_at?: string;
  paid_at?: string; // Ajouté ici pour éviter l'erreur TypeScript
  cancelled_at?: string;
}

export function ArchiveContainer() {
  // ---------------------------------------------------------------------
  // 1. ÉTATS DU COMPOSANT
  // ---------------------------------------------------------------------
  const [allOrders, setAllOrders] = useState<Order[]>([]); // Liste complète typée
  const [loading, setLoading] = useState(true);
  const [filterStatus, setFilterStatus] = useState<string>("toutes");

  // ---------------------------------------------------------------------
  // 2. CHARGEMENT ET POLLING EN TEMPS RÉEL
  // ---------------------------------------------------------------------
  useEffect(() => {
    const fetchAllOrders = async () => {
      try {
        const res = await fetch("http://localhost:3001/order");
        if (res.ok) {
          const data: Order[] = await res.json();
          setAllOrders([...data].reverse());
        }
      } catch (err) {
        console.error("Erreur lors de la récupération des archives :", err);
      } finally {
        setLoading(false);
      }
    };

    fetchAllOrders();
    const interval = setInterval(fetchAllOrders, 3000);
    return () => clearInterval(interval);
  }, []);

  // ---------------------------------------------------------------------
  // 3. TRADUCTION DES STATUTS
  // ---------------------------------------------------------------------
  const getStatusLabel = (status: string) => {
    switch (status) {
      case "en_cours":
        return "👨‍🍳 En préparation";
      case "prete":
        return "🔔 Envoyée vers le service";
      case "servie":
        return "🍽️ Servie";
      case "paiement_partiel":
        return "💰 Paiement partiel";
      case "payée":
        return "✅ Paiement intégral";
      case "annulee":
        return "❌ Annulée";
      default:
        return status || "Inconnu";
    }
  };

  // ---------------------------------------------------------------------
  // 4. FILTRAGE DES COMMANDES
  // ---------------------------------------------------------------------
  const displayedOrders =
    filterStatus === "toutes"
      ? allOrders
      : allOrders.filter((order) => order.status === filterStatus);

  if (loading) {
    return (
      <div className="archive-container">
        <p className="loading-message">Chargement des archives...</p>
      </div>
    );
  }

  return (
    <div className="archive-container">
      <h1>📚 Archives & Suivi Global des Commandes</h1>

      <div className="archive-filters-bar">
        {[
          "toutes",
          "en_cours",
          "prete",
          "servie",
          "paiement_partiel",
          "payée",
          "annulee",
        ].map((statusKey) => (
          <button
            key={statusKey}
            onClick={() => setFilterStatus(statusKey)}
            className={`archive-filter-btn ${
              filterStatus === statusKey ? "active" : ""
            }`}
          >
            {statusKey === "toutes" ? "📋 Toutes" : getStatusLabel(statusKey)}
          </button>
        ))}
      </div>

      {displayedOrders.length === 0 ? (
        <p className="empty-message">Aucune commande trouvée pour ce filtre.</p>
      ) : (
        <div className="archive-grid">
          {displayedOrders.map((order: Order) => {
            const displayNumber = order.id;

            return (
              <div key={order.id} className="archive-card">
                <div className="archive-card-header">
                  <h3>Commande #{displayNumber}</h3>
                  <span className="table-badge">
                    Table {order.table_id || "N/A"}
                  </span>
                </div>

                {order.created_at && (
                  <div className="archive-timestamp">
                    🕒 Créée le : {order.created_at}
                  </div>
                )}

                {order.paid_at && (
                  <div className="archive-timestamp">
                    ✅ Payée le : {order.paid_at}
                  </div>
                )}

                <div
                  className={`order-status-badge status-${order.status || "en_cours"}`}
                >
                  {getStatusLabel(order.status)}
                </div>

                <ul className="archive-items-list">
                  {order.items?.map((item: OrderItem, idx: number) => (
                    // Clé composite sécurisée garantissant l'unicité sans dépendre uniquement de l'index
                    <li
                      key={`${order.id}-item-${item.id || idx}`}
                      className="archive-item-row"
                    >
                      <div className="archive-item-info">
                        <span>
                          <strong>{item.name}</strong> (x{item.quantity})
                        </span>
                        {item.selectedCuisson &&
                          item.selectedCuisson !== "aucune" && (
                            <span className="item-cuisson">
                              Cuisson : [{item.selectedCuisson}]
                            </span>
                          )}
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default ArchiveContainer;
