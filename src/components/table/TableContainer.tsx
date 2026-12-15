/* ============================================================================
   NOM DU COMPOSANT : TableContainer
   FICHIER : TableContainer.tsx
   Rôle : Gère l'affichage, l'attribution et la libération des tables de la salle.
   MODIFICATIONS CLÉS :
   - Isolation stricte par équipe (`activeTeamId`).
   - Sécurité anti-vol : empêche une équipe de s'approprier une table verrouillée par une autre.
   - Sécurité de libération : interdit à une équipe de libérer la table d'une autre équipe.
   - Verrouillage "Démarrer la session" : empêche l'équipe active de démarrer une
     session sur une autre table si elle a déjà une table active assignée.
============================================================================ */

import { useState, useEffect } from "react";
import "../../pages/TablePage.css";
import type { User } from "../user/UserContainer";
import type { Order } from "../kitchen/KitchenContainer";
import { useToast } from "../../context/ToastContext";

// Interface représentant une table de la salle
interface Table {
  id: string;
  number: number;
  capacity: number;
  status: "libre" | "occupee";
  assignedUsers?: User[];
}

export function TableContainer() {
  const { showToast } = useToast();

  // États locaux du composant
  const [tables, setTables] = useState<Table[]>([]);
  const [activeUsers, setActiveUsers] = useState<User[]>([]);
  const [selectedTable, setSelectedTable] = useState<Table | null>(null);
  const [loading, setLoading] = useState<boolean>(true);

  // Récupération de l'identifiant unique de l'équipe active actuelle
  const activeTeamId = localStorage.getItem("activeTeamId") || "default_team";

  // Helper typé qui extrait l'identifiant de table déjà attribué à l'équipe active
  // (retourne null si aucune table n'est enregistrée pour cette équipe)
  const getCurrentTeamTableId = (): string | null => {
    const savedTeamTable = localStorage.getItem(
      `restaurantActiveTable_team_${activeTeamId}`,
    );
    if (!savedTeamTable) return null;

    try {
      const parsed: unknown = JSON.parse(savedTeamTable);
      if (
        typeof parsed === "object" &&
        parsed !== null &&
        "id" in parsed &&
        parsed.id !== undefined
      ) {
        return String((parsed as { id: string | number }).id);
      }
      return String(savedTeamTable);
    } catch {
      return String(savedTeamTable);
    }
  };

  // Identifiant de la table déjà sélectionnée / active pour l'équipe courante
  const currentTeamTableId = getCurrentTeamTableId();

  // Chargement initial des utilisateurs connectés et de la liste des tables depuis l'API
  useEffect(() => {
    const savedUsers = localStorage.getItem("activeUsers");
    if (savedUsers) {
      try {
        setActiveUsers(JSON.parse(savedUsers));
      } catch (e) {
        console.error("Erreur de parsing des utilisateurs actifs :", e);
      }
    }

    // Récupération des tables depuis le json-server
    fetch("http://localhost:3001/table")
      .then((res) => res.json() as Promise<Table[]>)
      .then((tableData) => {
        setTables(tableData);
        setLoading(false);
      })
      .catch((err) => {
        console.error("Erreur lors du chargement des tables :", err);
        showToast("Erreur de connexion avec le serveur des tables.", "error");
        setLoading(false);
      });
  }, [showToast]);

  // Synchronise la table sélectionnée si l'état global des tables est mis à jour
  useEffect(() => {
    if (selectedTable) {
      const currentVersion = tables.find((t) => t.id === selectedTable.id);
      if (currentVersion) {
        setSelectedTable(currentVersion);
      }
    }
  }, [tables, selectedTable?.id]);

  // Gestion de la sélection d'une table au clic
  const handleTableClick = (table: Table) => {
    setSelectedTable(table);
  };

  // ---------------------------------------------------------------------
  // 1. ATTRIBUTION DE LA TABLE À L'ÉQUIPE ACTIVE (Sécurité anti-conflit)
  // ---------------------------------------------------------------------
  const handleActionClick = async () => {
    if (!selectedTable) return;

    // Garde-fou : interdit de démarrer la session sur une autre table
    // si l'équipe active a déjà une table sélectionnée
    if (
      currentTeamTableId !== null &&
      currentTeamTableId !== String(selectedTable.id)
    ) {
      showToast(
        "❌ Vous avez déjà une table sélectionnée pour votre groupe de clients. Libérez-la d'abord avant d'en sélectionner une autre.",
        "warning",
      );
      return;
    }

    if (selectedTable.status === "libre") {
      if (activeUsers.length === 0) {
        showToast(
          "Aucun groupe de clients connecté ! Veuillez d'abord constituer votre groupe sur la page utilisateur.",
          "warning",
        );
        return;
      }

      // 🛡️ VÉRIFICATION STRICTE DE CONFLIT MULTI-ÉQUIPES :
      // Vérifie si la table n'est pas déjà verrouillée par une *autre* équipe active dans le localStorage
      const allKeys = Object.keys(localStorage);
      for (const key of allKeys) {
        if (
          key.startsWith("restaurantActiveTable_team_") &&
          !key.includes(`_team_${activeTeamId}`)
        ) {
          const savedTable = localStorage.getItem(key);
          if (savedTable) {
            try {
              const parsed = JSON.parse(savedTable);
              const assignedTableId =
                parsed.id !== undefined
                  ? String(parsed.id)
                  : String(savedTable);

              if (assignedTableId === String(selectedTable.id)) {
                showToast(
                  `❌ Impossible d'attribuer la Table ${selectedTable.number} : Elle est déjà verrouillée par un autre groupe actif !`,
                  "error",
                );
                return;
              }
            } catch {
              // Ignore les erreurs de parsing en cas de données corrompues
            }
          }
        }
      }

      try {
        // Mise à jour du statut de la table sur le serveur (json-server)
        const tableResponse = await fetch(
          `http://localhost:3001/table/${selectedTable.id}`,
          {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              status: "occupee",
              assignedUsers: activeUsers,
            }),
          },
        );
        if (!tableResponse.ok)
          throw new Error("Erreur de mise à jour de la table");

        const updatedTable: Table = {
          ...selectedTable,
          status: "occupee",
          assignedUsers: activeUsers,
        };

        // Sauvegarde cloisonnée de la table sous la clé spécifique de l'équipe active
        localStorage.setItem(
          `restaurantActiveTable_team_${activeTeamId}`,
          JSON.stringify({ id: updatedTable.id, number: updatedTable.number }),
        );

        // Sauvegarde globale pour rétrocompatibilité
        localStorage.setItem("activeTable", JSON.stringify(updatedTable));

        // Déclenchement d'événements pour synchroniser l'affichage instantanément
        window.dispatchEvent(new Event("storage"));
        window.dispatchEvent(new Event("local-storage-update"));

        setTables(
          tables.map((t) => (t.id === selectedTable.id ? updatedTable : t)),
        );
        setSelectedTable(updatedTable);

        showToast(
          `Table ${selectedTable.number} attribuée avec succès à votre groupe ! 🚀`,
          "success",
        );
      } catch (err) {
        showToast("Erreur lors de la communication avec le serveur.", "error");
        console.error(err);
      }
    }
  };

  // ---------------------------------------------------------------------
  // 2. LIBÉRATION DE LA TABLE (Sécurité d'appartenance et vérification des commandes)
  // ---------------------------------------------------------------------
  const handleFreeTable = async () => {
    if (!selectedTable) return;

    // 🛡️ VÉRIFICATION MULTI-ÉQUIPES : S'assurer que la table appartient bien à l'équipe active
    const assignedTeamKey = `restaurantActiveTable_team_${activeTeamId}`;
    const savedTableForTeam = localStorage.getItem(assignedTeamKey);
    let isTableOwnedByCurrentTeam = false;

    if (savedTableForTeam) {
      try {
        const parsed = JSON.parse(savedTableForTeam);
        const assignedId =
          parsed.id !== undefined
            ? String(parsed.id)
            : String(savedTableForTeam);
        if (assignedId === String(selectedTable.id)) {
          isTableOwnedByCurrentTeam = true;
        }
      } catch {
        if (String(savedTableForTeam) === String(selectedTable.id)) {
          isTableOwnedByCurrentTeam = true;
        }
      }
    }

    // Interdit à l'équipe active de libérer une table gérée par une autre équipe
    if (!isTableOwnedByCurrentTeam && selectedTable.status === "occupee") {
      showToast(
        `❌ Action interdite : Cette table est gérée par un autre groupe actif. Vous ne pouvez pas la libérer.`,
        "error",
      );
      return;
    }

    // Vérification du panier local associé à l'équipe
    const cartKey = `restaurantCart_team_${activeTeamId}`;
    const storedCart = localStorage.getItem(cartKey);
    let isCartEmpty = true;

    if (storedCart) {
      try {
        const parsedCart = JSON.parse(storedCart);
        if (Array.isArray(parsedCart) && parsedCart.length > 0) {
          isCartEmpty = false;
        }
      } catch (e) {
        console.error("Erreur parsing panier local :", e);
      }
    }

    // Vérification de la présence d'une commande active non soldée sur le serveur
    if (!isCartEmpty) {
      try {
        const res = await fetch("http://localhost:3001/order");
        const orders: Order[] = await res.json();

        const hasActiveOrderForTable = orders.some((order: Order) => {
          const isOrderActive =
            order.status &&
            order.status !== "payée" &&
            order.status !== "annulee";
          const matchesTable =
            String(order.table_id) === String(selectedTable.id);
          const matchesTeam = !order.team_id || order.team_id === activeTeamId;
          return isOrderActive && matchesTable && matchesTeam;
        });

        if (hasActiveOrderForTable) {
          showToast(
            `❌ Impossible de libérer la Table ${selectedTable.number} : Une commande est active pour votre groupe.`,
            "error",
          );
          return;
        }
      } catch (err) {
        console.error("Erreur vérification commandes :", err);
      }
    }

    try {
      // Libération effective sur le serveur
      const response = await fetch(
        `http://localhost:3001/table/${selectedTable.id}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            status: "libre",
            assignedUsers: [],
          }),
        },
      );

      if (!response.ok) throw new Error("Erreur libération table");

      const freedTable: Table = {
        ...selectedTable,
        status: "libre",
        assignedUsers: [],
      };

      setTables(
        tables.map((t) => (t.id === selectedTable.id ? freedTable : t)),
      );
      setSelectedTable(freedTable);

      // Nettoyage des clés locales associées à l'équipe pour cette table
      localStorage.removeItem(`restaurantActiveTable_team_${activeTeamId}`);
      localStorage.removeItem("activeTable");

      window.dispatchEvent(new Event("local-storage-update"));

      showToast(
        `Table ${selectedTable.number} libérée avec succès ! 🧹`,
        "info",
      );
    } catch (err) {
      console.error("Erreur lors de la libération :", err);
      showToast("Impossible de libérer la table.", "error");
    }
  };

  // Affichage pendant le chargement des données
  if (loading) {
    return (
      <div className="table-manager-container">
        <p>Chargement des tables...</p>
      </div>
    );
  }

  // Indique si l'équipe active a déjà une table sélectionnée différente de la table affichée
  const hasAnotherTableSelectedForTeam =
    selectedTable !== null &&
    currentTeamTableId !== null &&
    currentTeamTableId !== String(selectedTable.id);

  // Rendu graphique de la gestion des tables
  return (
    <div className="table-manager-container">
      {/* Bandeau d'information sur les serveurs connectés */}
      <div className="active-user-banner">
        <span>
          👤 Serveur.euse.s connecté.e.s :{" "}
          <strong>
            {activeUsers.length > 0
              ? activeUsers
                  .map((u) => `${u.first_name} ${u.last_name}`)
                  .join(", ")
              : "Aucun"}
          </strong>
        </span>
      </div>

      <div className="table-header">
        <h1 className="table-title">🪑 Attribution des Tables</h1>
      </div>

      {/* Grille visuelle de toutes les tables du restaurant */}
      <div className="tables-grid">
        {tables.map((table) => {
          const isSelected = selectedTable?.id === table.id;
          const isOccupied = table.status === "occupee";

          // Classes modificateurs gérant la couleur de bordure selon l'état et la sélection
          const cardStateClasses = [
            isOccupied ? "table-card--occupied" : "",
            isSelected ? "table-card--selected" : "",
          ]
            .filter(Boolean)
            .join(" ");

          return (
            <div
              key={table.id}
              className={`table-card ${cardStateClasses}`}
              onClick={() => handleTableClick(table)}
            >
              <div className="table-number">Table {table.number}</div>
              <div className="table-capacity">👥 {table.capacity} Couverts</div>
              <span
                className={`table-status ${isOccupied ? "status-occupied" : "status-free"}`}
              >
                {isOccupied ? `Occupée` : "Libre"}
              </span>
            </div>
          );
        })}
      </div>

      {/* Panneau contextuel d'actions pour la table sélectionnée */}
      {selectedTable && (
        <div className="selected-table-panel">
          <h3>
            {selectedTable.status === "occupee" &&
              `⚠️ Table ${selectedTable.number} occupée`}
            {selectedTable.status === "libre" &&
              `✅ Table ${selectedTable.number} sélectionnée`}
          </h3>
          {selectedTable.status === "libre" && (
            <button
              className="action-btn"
              onClick={handleActionClick}
              disabled={hasAnotherTableSelectedForTeam}
              aria-disabled={hasAnotherTableSelectedForTeam}
            >
              {hasAnotherTableSelectedForTeam
                ? "Table déjà sélectionnée pour votre groupe"
                : "Démarrer la session"}
            </button>
          )}
          {selectedTable.status === "occupee" && (
            <button
              className="action-btn action-btn--danger"
              onClick={handleFreeTable}
            >
              Libérer la table 🧹
            </button>
          )}
        </div>
      )}
    </div>
  );
}

export default TableContainer;
