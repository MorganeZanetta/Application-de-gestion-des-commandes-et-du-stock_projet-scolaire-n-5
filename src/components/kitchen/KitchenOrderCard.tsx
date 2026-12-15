/* ============================================================================
   NOM DU COMPOSANT : KitchenOrderCard
   FICHIER : KitchenOrderCard.tsx
   Rôle : Représente une carte de commande (ticket KOT) avec 3 états séquentiels :
   - État 1 (Neutre) : Pas de cases à cocher, uniquement le bouton "Lancer la cuisson".
   - État 2 (Cuisson) : Apparition des cases à cocher et du bouton "Commande prête" (bloqué si tout n'est pas coché).
   - État 3 (Prêt / Servi) : Transmission au service et clôture.
   - Respect strict du CSS externe (zéro style en ligne).
============================================================================ */

import type { OrderItem } from "./KitchenContainer";

interface KitchenOrderCardProps {
  orderId: string;
  displayNumber: string;
  tableId?: number | string;
  status: string;
  items: OrderItem[];
  dishesReadyState: { [key: string]: boolean };
  onDishStatusChange: (itemIndex: number, isReady: boolean) => void;
  onStartCooking: (orderId: string) => void;
  onSendOrder: (orderId: string) => void;
  onMarkAsServed: (orderId: string) => void;
}

export function KitchenOrderCard({
  orderId,
  displayNumber,
  tableId,
  status,
  items,
  dishesReadyState,
  onDishStatusChange,
  onStartCooking,
  onSendOrder,
  onMarkAsServed,
}: KitchenOrderCardProps) {
  // 🛡️ VÉRIFICATION MÉTIER : Vérifie si TOUS les articles du ticket ont été cochés
  const allItemsChecked = items.every((_, index) => {
    return dishesReadyState[`${orderId}-${index}`] === true;
  });

  // Normalisation du statut par défaut
  const currentStatus = status || "en_cours";

  // Détermination de l'état actuel de la carte
  // État 1 : Neutre (en_cours ou en_attente)
  const isNeutralState =
    currentStatus === "en_cours" || currentStatus === "en_attente";
  // État 2 : En préparation / Cuisson lancée
  const isPreparationState = currentStatus === "en_preparation";
  // État 3 : Prêt / Servi
  const isReadyState = currentStatus === "prete";
  const isServedState = currentStatus === "servie";

  return (
    <div className="kitchen-card">
      {/* En-tête du ticket : Numéro formaté et badge de table */}
      <div className="kitchen-card-header">
        <h3>N° {displayNumber}</h3>
        <span className="table-badge">Table {tableId || "?"}</span>
      </div>

      {/* Badge dynamique reflétant le statut global de la commande */}
      <div className="order-status-badge-card">
        <span className={`order-status-badge status-${currentStatus}`}>
          {currentStatus.replace("_", " ").toUpperCase()}
        </span>
      </div>

      {/* Liste des articles commandés */}
      <ul className="kitchen-items-list">
        {items.map((item, index) => {
          const isReady = dishesReadyState[`${orderId}-${index}`] || false;

          return (
            <li key={index} className="kitchen-item-row">
              <div className="kitchen-item-info">
                <span>
                  <strong>{item.quantity}x</strong> {item.name}
                </span>
                {item.selectedCuisson && item.selectedCuisson !== "aucune" && (
                  <span className="item-cuisson">
                    Cuisson : {item.selectedCuisson}
                  </span>
                )}
              </div>

              {/* 👁️ RÈGLE DES ÉTATS : Les cases à cocher n'apparaissent qu'à partir de l'État 2 (en_preparation) */}
              {isPreparationState && (
                <input
                  type="checkbox"
                  checked={isReady}
                  onChange={(e) => onDishStatusChange(index, e.target.checked)}
                />
              )}
            </li>
          );
        })}
      </ul>

      {/* Zone des boutons d'action selon l'état séquentiel */}
      <div className="card-actions">
        {/* ÉTAT 1 : État Neutre -> Bouton unique "Lancer la cuisson" */}
        {isNeutralState && (
          <button
            className="status-toggle-btn preparing"
            onClick={() => onStartCooking(orderId)}
          >
            🔥 Lancer la cuisson
          </button>
        )}

        {/* ÉTAT 2 : Cuisson en cours -> Bouton "Commande prête" (Désactivé tant que tout n'est pas coché) */}
        {isPreparationState && (
          <button
            className={`send-order-btn ${allItemsChecked ? "active" : "disabled"}`}
            onClick={() => {
              if (allItemsChecked) {
                onSendOrder(orderId);
              }
            }}
            disabled={!allItemsChecked}
            title={
              !allItemsChecked
                ? "Veuillez cocher tous les plats pour valider que la commande est prête."
                : "Tous les plats sont prêts !"
            }
          >
            {allItemsChecked ? "✅ Commande prête" : "⏳ Cochez tous les plats"}
          </button>
        )}

        {/* ÉTAT 3 : Prêt -> Marquer comme servi en salle */}
        {isReadyState && (
          <button
            className="send-order-btn btn-served-action"
            onClick={() => onMarkAsServed(orderId)}
          >
            🍽️ Marquer comme servi
          </button>
        )}

        {/* Clôture : Servi */}
        {isServedState && <p className="status-info-text">✨ Servi en salle</p>}
      </div>
    </div>
  );
}

export default KitchenOrderCard;
