/* ============================================================================
   NOM DU COMPOSANT : CartModal
   FICHIER : CartModal.tsx
   
   Rôle : Modale interactive de gestion du panier et de paiement de l'équipe active.
   - Gère la sélection des articles pour le paiement (total ou partiel).
   - Permet l'attribution des plats aux utilisateurs connectés.
   - Gère le verrouillage de l'envoi en cuisine et l'activation du paiement.
   - Zéro style en ligne : respect exclusif de la feuille de style externe.
============================================================================ */

import type { CartItem } from "./DishSelector";
import type { User } from "../user/UserContainer";
import "../../pages/OrderPage.css";

interface CartModalProps {
  isOpen: boolean;
  cartItems: CartItem[];
  selectedForPayment: string[];
  totalSelectedPrice: number;
  activeUsers: User[];
  onClose: () => void;
  onAddToCart: (id: string, cuisson?: string) => void;
  onDecrementCart: (cartItemId: string) => void;
  onRemoveFromCart: (cartItemId: string) => void;
  onToggleSelect: (cartItemId: string) => void;
  onSelectAll: () => void;
  onValidateCheckout: () => void;
  onClientPayment: () => void;
  orderStatus: string;
  onAssignUser: (cartItemId: string, cuisson: string, userId: string) => void;
}

export function CartModal({
  isOpen,
  cartItems,
  selectedForPayment,
  totalSelectedPrice,
  activeUsers,
  onClose,
  onAddToCart,
  onDecrementCart,
  onRemoveFromCart,
  onToggleSelect,
  onSelectAll,
  onValidateCheckout,
  onClientPayment,
  orderStatus,
  onAssignUser,
}: CartModalProps) {
  if (!isOpen) return null;

  // Vérifie si la commande a déjà été envoyée en cuisine
  const isOrderAlreadySent = orderStatus !== "aucune" && orderStatus !== "none";

  // Le paiement est autorisé si la commande est prête, servie, ou déjà en cours de paiement partiel
  const isPaymentAllowed =
    orderStatus === "prete" ||
    orderStatus === "servie" ||
    orderStatus === "paiement_partiel";

  return (
    <div className="cart-modal-overlay">
      <div className="cart-modal-content">
        <div className="cart-modal-header">
          <h2>🛒 Panier de l'Équipe Active</h2>
          <button className="close-modal-btn" onClick={onClose}>
            &times;
          </button>
        </div>

        <div className="cart-modal-body">
          {cartItems.length === 0 ? (
            <p className="empty-cart-message">
              Votre panier est actuellement vide pour cette équipe.
            </p>
          ) : (
            <>
              <div className="cart-select-all-row">
                <button className="select-all-btn" onClick={onSelectAll}>
                  Tout sélectionner / désélectionner
                </button>
                <span className="cart-items-count">
                  {cartItems.reduce((acc, item) => acc + item.quantity, 0)}{" "}
                  article(s)
                </span>
              </div>

              <ul className="cart-items-list">
                {cartItems.map((item) => {
                  const isSelected = selectedForPayment.includes(
                    item.cartItemId,
                  );
                  // Grise et bloque la poubelle uniquement quand le statut passe en "en_preparation"
                  const isTrashDisabled =
                    orderStatus === "en_preparation" ||
                    orderStatus === "prete" ||
                    orderStatus === "servie";
                  return (
                    <li key={item.cartItemId} className="cart-item-row">
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => onToggleSelect(item.cartItemId)}
                      />

                      <div className="cart-item-details">
                        <span className="cart-item-name">{item.name}</span>
                        {item.selectedCuisson &&
                          item.selectedCuisson !== "aucune" && (
                            <span className="cart-item-cuisson">
                              Cuisson : [{item.selectedCuisson}]
                            </span>
                          )}
                        <span className="cart-item-price">
                          {(item.price * item.quantity).toFixed(2)} €
                        </span>
                      </div>

                      {activeUsers.length > 0 && (
                        <select
                          value={item.assignedUserId || ""}
                          onChange={(e) =>
                            onAssignUser(
                              item.cartItemId,
                              item.selectedCuisson,
                              e.target.value,
                            )
                          }
                          className="cart-user-select"
                        >
                          <option value="">-- Attribuer à --</option>
                          {activeUsers.map((user) => (
                            <option key={user.id} value={user.id}>
                              {user.first_name} {user.last_name}
                            </option>
                          ))}
                        </select>
                      )}

                      <div className="cart-quantity-controls">
                        <button
                          onClick={() => onDecrementCart(item.cartItemId)}
                          className="qty-btn"
                        >
                          -
                        </button>
                        <span className="cart-item-qty">{item.quantity}</span>
                        <button
                          onClick={() =>
                            onAddToCart(item.id, item.selectedCuisson)
                          }
                          className="qty-btn"
                        >
                          +
                        </button>
                        {/* Poubelle grisée et désactivée lorsque la commande est en préparation */}
                        <button
                          type="button"
                          disabled={isTrashDisabled}
                          aria-disabled={isTrashDisabled}
                          title={
                            isTrashDisabled
                              ? "Suppression impossible : commande en préparation"
                              : "Supprimer l'article"
                          }
                          onClick={() => {
                            if (isTrashDisabled) return;
                            onRemoveFromCart(item.cartItemId);
                          }}
                          className={`remove-btn ${isTrashDisabled ? "disabled" : ""}`}
                        >
                          🗑️
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </>
          )}
        </div>

        <div className="cart-modal-footer">
          <div className="cart-total-section">
            <span>Total sélectionné :</span>
            <strong className="cart-total-amount">
              {totalSelectedPrice.toFixed(2)} €
            </strong>
          </div>

          <div className="cart-actions-group">
            <button
              onClick={onValidateCheckout}
              disabled={isOrderAlreadySent}
              className={`action-btn send-kitchen-btn ${isOrderAlreadySent ? "disabled" : ""}`}
            >
              {isOrderAlreadySent
                ? "🔒 Commande déjà envoyée"
                : "🚀 Envoyer la commande en cuisine"}
            </button>

            <button
              onClick={onClientPayment}
              disabled={!isPaymentAllowed}
              className={`action-btn client-pay-btn ${isPaymentAllowed ? "active" : "disabled"}`}
            >
              {isPaymentAllowed ? "💳 Payer l'addition" : "⏳ Paiement bloqué"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export default CartModal;
