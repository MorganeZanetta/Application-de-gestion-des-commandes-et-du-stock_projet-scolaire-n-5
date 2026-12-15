/* ============================================================================
   NOM DU COMPOSANT : DishSelector
   FICHIER : DishSelector.tsx
   Rôle principal : Écran central de commande du restaurant.
   - Gère l'isolation stricte par équipe active (`activeTeamId`).
   - Synchronise et lit directement la table assignée à l'équipe.
   - Gère le catalogue, les cuissons, les stocks d'ingrédients et le panier.
   - Gère le cycle complet de paiement (intégral ou partiel par articles cochés) 
     et la réinitialisation sécurisée.
============================================================================ */

import { useEffect, useState } from "react";
import DishCard, { type CookingType } from "./DishCard";
import { Header } from "./Header";
import { CategorySidebar } from "./CategorySidebar";
import { CartModal } from "./CartModal";
import type { User } from "../user/UserContainer";
import "../../pages/OrderPage.css";

// --- INTERFACES TYPESCRIPT STRICTES (Zéro 'any') ---

export interface Category {
  id: string;
  name: string;
  color?: string;
}

export interface Course {
  id: string;
  name: string;
  image: string;
  description: string;
  price: number;
  category_id: number;
  availability: boolean;
  stock?: number;
}

export interface OrderRecord {
  id: string;
  team_id?: string;
  table_id?: number | null;
  status: string; // "en_cours" | "en_preparation" | "prete" | "servie" | "paiement_partiel" | "payée" | "annulee"
}

export interface CartItem {
  cartItemId: string;
  id: string;
  name: string;
  image: string;
  description: string;
  price: number;
  category_id: number;
  availability: boolean;
  stock?: number;
  quantity: number;
  selectedCuisson: CookingType;
  assignedUserId?: string;
  itemStatus?: "en_preparation" | "servi";
}

// --- UTILITAIRE : Lecture sécurisée de la table active propre à l'équipe ---
function readSavedTableId(teamId: string): string | null {
  const savedTable = localStorage.getItem(
    `restaurantActiveTable_team_${teamId}`,
  );
  if (!savedTable) return null;

  try {
    const parsed = JSON.parse(savedTable);
    if (parsed && typeof parsed === "object" && parsed.id !== undefined) {
      return String(parsed.id);
    }
    return String(parsed);
  } catch {
    return savedTable;
  }
}

export function DishSelector() {
  // -------------------------------------------------------------------
  // 1. ÉTATS LOCAUX DU COMPOSANT
  // -------------------------------------------------------------------
  const [categories, setCategories] = useState<Category[]>([]);
  const [courses, setCourses] = useState<Course[]>([]);
  const [activeUsers, setLocalActiveUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [isResetting, setIsResetting] = useState<boolean>(false);
  const [selectedCategoryId, setSelectedCategoryId] = useState<string | null>(
    null,
  );

  // Récupération de l'identifiant de l'équipe active actuelle
  const activeTeamId = localStorage.getItem("activeTeamId") || "default_team";

  // Récupération de l'ID de la table liée spécifiquement à cette équipe
  const [activeTableId, setActiveTableId] = useState<string | null>(() =>
    readSavedTableId(activeTeamId),
  );

  // Stockage temporaire des choix de cuisson par plat avant ajout au panier
  const [cuissonsSelectionnees, setCuissonsSelectionnees] = useState<{
    [key: string]: CookingType;
  }>({});

  // Panier cloisonné par équipe (chargé depuis le localStorage)
  const [cartItems, setCartItems] = useState<CartItem[]>(() => {
    const savedCart = localStorage.getItem(
      `restaurantCart_team_${activeTeamId}`,
    );
    return savedCart ? JSON.parse(savedCart) : [];
  });

  // Identifiant de la commande active en cuisine pour cette équipe
  const [activeOrderId, setActiveOrderId] = useState<string | null>(() => {
    return (
      localStorage.getItem(`restaurantActiveOrderId_team_${activeTeamId}`) ||
      null
    );
  });

  const [orderStatus, setOrderStatus] = useState<string>("aucune");
  const [isCheckoutOpen, setIsCheckoutOpen] = useState<boolean>(false);
  const [isHovered, setIsHovered] = useState<boolean>(false);
  const [selectedForPayment, setSelectedForPayment] = useState<string[]>([]);

  // -------------------------------------------------------------------
  // 2. SYNCHRONISATION AUTOMATIQUE & EFFETS (LocalStorage & Polling)
  // -------------------------------------------------------------------
  useEffect(() => {
    const savedCart = localStorage.getItem(
      `restaurantCart_team_${activeTeamId}`,
    );
    setCartItems(savedCart ? JSON.parse(savedCart) : []);

    const savedOrder = localStorage.getItem(
      `restaurantActiveOrderId_team_${activeTeamId}`,
    );
    setActiveOrderId(savedOrder || null);

    setActiveTableId(readSavedTableId(activeTeamId));
  }, [activeTeamId]);

  useEffect(() => {
    const syncTableFromStorage = () => {
      const latestTableId = readSavedTableId(activeTeamId);
      setActiveTableId((prev) =>
        prev !== latestTableId ? latestTableId : prev,
      );
    };

    window.addEventListener("storage", syncTableFromStorage);
    window.addEventListener("local-storage-update", syncTableFromStorage);
    return () => {
      window.removeEventListener("storage", syncTableFromStorage);
      window.removeEventListener("local-storage-update", syncTableFromStorage);
    };
  }, [activeTeamId]);

  // Polling pour suivre le statut de la commande en temps réel depuis le serveur
  useEffect(() => {
    if (!activeOrderId) {
      setOrderStatus("aucune");
      return;
    }

    const checkOrderStatus = async () => {
      try {
        const res = await fetch(`http://localhost:3001/order/${activeOrderId}`);
        if (res.ok) {
          const orderData: OrderRecord = await res.json();
          setOrderStatus(orderData.status);
        }
      } catch (err) {
        console.error("Erreur polling statut commande :", err);
      }
    };

    checkOrderStatus();
    const interval = setInterval(checkOrderStatus, 3000);
    return () => clearInterval(interval);
  }, [activeOrderId]);

  useEffect(() => {
    const savedUsers = localStorage.getItem("activeUsers");
    if (savedUsers) {
      try {
        setLocalActiveUsers(JSON.parse(savedUsers));
      } catch (e) {
        console.error("Erreur parsing activeUsers", e);
      }
    }

    const fetchData = async () => {
      try {
        const [catRes, courseRes] = await Promise.all([
          fetch("http://localhost:3001/category"),
          fetch("http://localhost:3001/course"),
        ]);

        const catData: Category[] = await catRes.json();
        const courseData: Course[] = await courseRes.json();

        setCategories(catData);
        setCourses(courseData);

        if (catData.length > 0) {
          setSelectedCategoryId(catData[0].id);
        }
        setLoading(false);
      } catch (err) {
        console.error("Erreur chargement données API", err);
        setLoading(false);
      }
    };

    fetchData();
  }, []);

  // -------------------------------------------------------------------
  // 3. GESTION DU PANIER ET DES CUISSONS
  // -------------------------------------------------------------------
  const handleSelectCuisson = (dishId: string, cuisson: CookingType) => {
    setCuissonsSelectionnees((prev) => ({
      ...prev,
      [dishId]: cuisson,
    }));
  };

  const handleAddToCart = (id: string, cuisson?: CookingType) => {
    const dishToAdd = courses.find((d) => d.id === id);
    if (!dishToAdd || !dishToAdd.availability) return;

    const defaultUserId =
      activeUsers.length > 0 ? activeUsers[0].id : undefined;
    const effectiveCuisson = cuisson || "aucune";
    const uniqueCartItemId = `${id}-${effectiveCuisson}-${Date.now()}`;

    const newItem: CartItem = {
      cartItemId: uniqueCartItemId,
      id: dishToAdd.id,
      name: dishToAdd.name,
      image: dishToAdd.image,
      description: dishToAdd.description,
      price: dishToAdd.price,
      category_id: dishToAdd.category_id,
      availability: dishToAdd.availability,
      quantity: 1,
      selectedCuisson: effectiveCuisson,
      assignedUserId: defaultUserId,
      itemStatus: "en_preparation",
    };

    setCartItems((prev) => {
      const updated = [...prev, newItem];
      localStorage.setItem(
        `restaurantCart_team_${activeTeamId}`,
        JSON.stringify(updated),
      );
      return updated;
    });

    setSelectedForPayment((prev) => [...prev, uniqueCartItemId]);
  };

  const handleDecrementCart = (cartItemId: string) => {
    setCartItems((prev) => {
      const updated = prev
        .map((item) => {
          if (item.cartItemId === cartItemId) {
            return { ...item, quantity: item.quantity - 1 };
          }
          return item;
        })
        .filter((item) => item.quantity > 0);

      localStorage.setItem(
        `restaurantCart_team_${activeTeamId}`,
        JSON.stringify(updated),
      );
      return updated;
    });
  };

  const handleRemoveFromCart = (cartItemId: string) => {
    if (orderStatus === "en_preparation") return;
    setCartItems((prev) => {
      const updated = prev.filter((item) => item.cartItemId !== cartItemId);
      localStorage.setItem(
        `restaurantCart_team_${activeTeamId}`,
        JSON.stringify(updated),
      );
      return updated;
    });
    setSelectedForPayment((prev) => prev.filter((id) => id !== cartItemId));
  };

  const handleAssignUser = (
    cartItemId: string,
    _cuisson: string,
    userId: string,
  ) => {
    setCartItems((prev) => {
      const updated = prev.map((item) =>
        item.cartItemId === cartItemId
          ? { ...item, assignedUserId: userId }
          : item,
      );
      localStorage.setItem(
        `restaurantCart_team_${activeTeamId}`,
        JSON.stringify(updated),
      );
      return updated;
    });
  };

  // -------------------------------------------------------------------
  // 4. VALIDATION DE LA COMMANDE EN CUISINE
  // -------------------------------------------------------------------
  const handleValidateCheckout = async () => {
    if (cartItems.length === 0) {
      alert("Votre panier est vide.");
      return;
    }

    const resolvedTableId = readSavedTableId(activeTeamId) || activeTableId;

    if (!resolvedTableId) {
      alert(
        "⚠️ Aucune table n'est associée à ce groupe ! Veuillez sélectionner une table en salle.",
      );
      return;
    }

    try {
      const ordersRes = await fetch("http://localhost:3001/order");
      const existingOrders: OrderRecord[] = await ordersRes.json();

      let nextSequentialId = "001";
      if (existingOrders && existingOrders.length > 0) {
        const numericIds = existingOrders.map((o) => parseInt(o.id, 10) || 0);
        nextSequentialId = String(Math.max(...numericIds, 0) + 1).padStart(
          3,
          "0",
        );
      }

      const orderPayload = {
        id: nextSequentialId,
        team_id: activeTeamId,
        table_id: Number(resolvedTableId),
        items: cartItems,
        total_amount: cartItems.reduce(
          (sum, item) => sum + item.price * item.quantity,
          0,
        ),
        user_ids: activeUsers.map((u) => u.id),
        status: "en_cours",
        created_at: new Date().toLocaleString(),
      };

      const response = await fetch("http://localhost:3001/order", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(orderPayload),
      });

      if (response.ok) {
        const newOrder: OrderRecord = await response.json();
        setActiveOrderId(newOrder.id);
        localStorage.setItem(
          `restaurantActiveOrderId_team_${activeTeamId}`,
          newOrder.id,
        );
        setOrderStatus("en_cours");
        setIsCheckoutOpen(false);
      }
    } catch (err) {
      console.error("Erreur lors de la validation de la commande", err);
    }
  };

  // -------------------------------------------------------------------
  // 5. GESTION DU PAIEMENT (Intégral ou Partiel)
  // -------------------------------------------------------------------
  const handleClientPayment = async () => {
    if (selectedForPayment.length === 0) {
      alert("Veuillez sélectionner au moins un article à payer.");
      return;
    }

    try {
      // Détermine si tous les articles du panier sont payés (Paiement total)
      const isFullPayment = selectedForPayment.length === cartItems.length;
      const newStatus = isFullPayment ? "payée" : "paiement_partiel";

      if (activeOrderId) {
        // Mise à jour du statut de la commande sur le serveur
        await fetch(`http://localhost:3001/order/${activeOrderId}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ status: newStatus }),
        });
      }

      if (isFullPayment) {
        // Paiement total : Libération de la table et nettoyage complet
        const resolvedTableId = readSavedTableId(activeTeamId) || activeTableId;
        if (resolvedTableId) {
          await fetch(`http://localhost:3001/table/${resolvedTableId}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ status: "libre", assignedUsers: [] }),
          });
        }

        // Nettoyage du stockage local de l'équipe
        localStorage.removeItem(`restaurantCart_team_${activeTeamId}`);
        localStorage.removeItem(`restaurantActiveOrderId_team_${activeTeamId}`);
        localStorage.removeItem(`restaurantActiveTable_team_${activeTeamId}`);
        localStorage.removeItem("activeTable");

        window.dispatchEvent(new Event("storage"));
        window.dispatchEvent(new Event("local-storage-update"));

        setCartItems([]);
        setActiveOrderId(null);
        setOrderStatus("aucune");
        setActiveTableId(null);
        setSelectedForPayment([]);
        setIsCheckoutOpen(false);

        alert("Paiement total effectué avec succès ! Merci et au revoir.");
      } else {
        // Paiement partiel : Suppression des articles réglés du panier local
        const remainingCart = cartItems.filter(
          (item) => !selectedForPayment.includes(item.cartItemId),
        );

        setCartItems(remainingCart);
        localStorage.setItem(
          `restaurantCart_team_${activeTeamId}`,
          JSON.stringify(remainingCart),
        );

        setSelectedForPayment([]);
        setOrderStatus(newStatus);
        alert("Paiement partiel enregistré avec succès !");
      }
    } catch (err) {
      console.error("Erreur lors du traitement du paiement :", err);
      alert("Une erreur est survenue lors du paiement.");
    }
  };

  // -------------------------------------------------------------------
  // 6. RÉINITIALISATION SÉCURISÉE (UX & Règles Métier Strictes)
  // -------------------------------------------------------------------
  const handleFullResetOrder = async () => {
    if (cartItems.length === 0 && !activeOrderId) {
      alert("Aucun élément à réinitialiser.");
      return;
    }

    setIsResetting(true);

    try {
      let currentOrderStatus = orderStatus;

      if (activeOrderId) {
        const orderRes = await fetch(
          `http://localhost:3001/order/${activeOrderId}`,
        );
        if (orderRes.ok) {
          const serverOrder: OrderRecord = await orderRes.json();
          currentOrderStatus = serverOrder.status;
        }
      }

      if (
        currentOrderStatus === "en_preparation" ||
        currentOrderStatus === "prete" ||
        currentOrderStatus === "servie" ||
        currentOrderStatus === "paiement_partiel"
      ) {
        alert(
          "❌ Action impossible : La préparation de la commande est en cours ou le service est engagé.\n\n" +
            "La table ne peut pas être libérée tant que l'addition n'a pas été totalement payée.",
        );
        setIsResetting(false);
        return;
      }

      const confirmMessage = activeOrderId
        ? "Voulez-vous annuler la commande en cours et vider le panier ?"
        : "Voulez-vous vider le panier ?";

      if (!window.confirm(confirmMessage)) {
        setIsResetting(false);
        return;
      }

      if (activeOrderId && currentOrderStatus === "en_cours") {
        await fetch(`http://localhost:3001/order/${activeOrderId}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            status: "annulee",
            cancelled_at: new Date().toLocaleString(),
          }),
        });
      }

      const resolvedTableId = readSavedTableId(activeTeamId) || activeTableId;
      if (resolvedTableId) {
        try {
          await fetch(`http://localhost:3001/table/${resolvedTableId}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              status: "libre",
              assignedUsers: [],
            }),
          });
        } catch (tableErr) {
          console.error(
            "Erreur lors de la libération serveur de la table :",
            tableErr,
          );
        }
      }

      localStorage.removeItem(`restaurantCart_team_${activeTeamId}`);
      localStorage.removeItem(`restaurantActiveOrderId_team_${activeTeamId}`);
      localStorage.removeItem(`restaurantActiveTable_team_${activeTeamId}`);
      localStorage.removeItem("activeTable");

      window.dispatchEvent(new Event("storage"));
      window.dispatchEvent(new Event("local-storage-update"));

      setCartItems([]);
      setActiveOrderId(null);
      setOrderStatus("aucune");
      setActiveTableId(null);
      setSelectedForPayment([]);
      setIsCheckoutOpen(false);

      alert(
        "Réinitialisation effectuée avec succès ! La table est de nouveau libre.",
      );
    } catch (err) {
      console.error("Erreur lors de la réinitialisation sécurisée :", err);
      alert(
        "Une erreur est survenue lors de la tentative de réinitialisation.",
      );
    } finally {
      setIsResetting(false);
    }
  };

  // -------------------------------------------------------------------
  // 7. RENDU GRAPHIQUE
  // -------------------------------------------------------------------
  if (loading) {
    return (
      <div className="dish-selector">
        <p>Chargement des données de commande...</p>
      </div>
    );
  }

  const filteredCourses = selectedCategoryId
    ? courses.filter(
        (dish) => Number(dish.category_id) === Number(selectedCategoryId),
      )
    : courses;

  const totalItems = cartItems.reduce((sum, item) => sum + item.quantity, 0);
  const totalSelectedPrice = cartItems
    .filter((item) => selectedForPayment.includes(item.cartItemId))
    .reduce((sum, item) => sum + item.price * item.quantity, 0);

  return (
    <div className="dish-selector-wrapper">
      <div className="active-team-banner">
        <span>
          👤 Groupe actif :{" "}
          <strong>
            {activeUsers.length > 0
              ? activeUsers
                  .map((u) => `${u.first_name} ${u.last_name}`)
                  .join(", ")
              : "Aucun groupe"}
          </strong>
          {activeTableId && (
            <span className="active-team-meta">
              📍 Table liée : <strong>#{activeTableId}</strong>
            </span>
          )}
          {activeOrderId && (
            <span className="active-team-meta">
              📋 Commande N° : <strong>{activeOrderId}</strong> (Statut :{" "}
              <em>{orderStatus}</em>)
            </span>
          )}
        </span>

        {(cartItems.length > 0 || activeOrderId) && (
          <button
            onClick={handleFullResetOrder}
            disabled={isResetting}
            className="action-btn reset-btn"
            style={{
              marginLeft: "20px",
              backgroundColor: isResetting ? "#9ca3af" : "#ef4444",
              color: "#fff",
              cursor: isResetting ? "not-allowed" : "pointer",
            }}
          >
            {isResetting ? "⏳ Traitement..." : "🗑️ Réinitialiser / Annuler"}
          </button>
        )}
      </div>

      <Header
        totalItems={totalItems}
        cartItems={cartItems}
        isHovered={isHovered}
        setIsHovered={setIsHovered}
        onOpenCheckout={() => setIsCheckoutOpen(true)}
      />

      <div className="order-layout">
        <CategorySidebar
          categories={categories}
          selectedCategoryId={selectedCategoryId}
          onSelectCategory={(id) => setSelectedCategoryId(String(id))}
        />

        <main className="dishes-container">
          {filteredCourses.map((dish) => (
            <DishCard
              key={dish.id}
              id={dish.id}
              name={dish.name}
              description={dish.description}
              image={dish.image}
              price={dish.price}
              available={dish.availability}
              categoryId={dish.category_id}
              cuissonActuelle={cuissonsSelectionnees[dish.id] || "aucune"}
              onSelectCuisson={(cuisson) =>
                handleSelectCuisson(dish.id, cuisson)
              }
              onAddToCart={(id, cuisson) => handleAddToCart(id, cuisson)}
            />
          ))}
        </main>
      </div>

      <CartModal
        isOpen={isCheckoutOpen}
        cartItems={cartItems}
        selectedForPayment={selectedForPayment}
        totalSelectedPrice={totalSelectedPrice}
        activeUsers={activeUsers}
        onClose={() => setIsCheckoutOpen(false)}
        onAddToCart={(id, cuisson) =>
          handleAddToCart(id, cuisson as CookingType)
        }
        onDecrementCart={(cartItemId) => handleDecrementCart(cartItemId)}
        onRemoveFromCart={(cartItemId) => handleRemoveFromCart(cartItemId)}
        onToggleSelect={(cartItemId) => {
          setSelectedForPayment((prev) =>
            prev.includes(cartItemId)
              ? prev.filter((i) => i !== cartItemId)
              : [...prev, cartItemId],
          );
        }}
        onSelectAll={() => {
          setSelectedForPayment(
            selectedForPayment.length === cartItems.length
              ? []
              : cartItems.map((i) => i.cartItemId),
          );
        }}
        onValidateCheckout={handleValidateCheckout}
        onClientPayment={handleClientPayment} // 👈 Relié à la vraie fonction de paiement
        orderStatus={orderStatus}
        onAssignUser={handleAssignUser}
      />
    </div>
  );
}

export default DishSelector;
