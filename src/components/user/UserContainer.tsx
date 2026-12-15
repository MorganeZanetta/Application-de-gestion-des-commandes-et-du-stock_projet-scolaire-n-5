/* ============================================================================
   NOM DU COMPOSANT : UserContainer
   FICHIER : UserContainer.tsx
   Rôle : Gestion des équipes de la salle/restaurant avec typage strict.
============================================================================ */

import { useState, useEffect } from "react";
import "../../pages/UserPage.css";
import { useToast } from "../../context/ToastContext";

const API_BASE_URL = "http://localhost:3001";

export interface User {
  id: string;
  last_name: string;
  first_name: string;
}

export interface Team {
  id: string;
  name: string;
  members: User[];
}

// Interface Order typée pour éviter tout usage de 'any'
export interface Order {
  id: string;
  status: string;
  user_ids?: string[];
  table_id?: number | string;
}

export function UserContainer() {
  const { showToast } = useToast();
  const [users, setUsers] = useState<User[]>([]);
  const [selectedUsers, setSelectedUsers] = useState<User[]>([]);
  const [teamName, setTeamName] = useState<string>("");

  const [savedTeams, setSavedTeams] = useState<Team[]>(() => {
    const stored = localStorage.getItem("restaurantTeams");
    if (stored) {
      try {
        return JSON.parse(stored);
      } catch (e) {
        console.error("Erreur de parsing des groupes initiaux :", e);
      }
    }
    return [];
  });

  const [activeTeamId, setActiveTeamId] = useState<string | null>(() => {
    return localStorage.getItem("activeTeamId");
  });

  const [loading, setLoading] = useState<boolean>(true);

  useEffect(() => {
    fetch(`${API_BASE_URL}/user`)
      .then((res) => {
        if (!res.ok) throw new Error("Erreur réseau");
        return res.json() as Promise<User[]>;
      })
      .then((userData) => {
        setUsers(userData);
        setLoading(false);
      })
      .catch((err) => {
        console.error("Erreur lors du chargement des utilisateurs :", err);
        showToast("Erreur de connexion avec le serveur.", "error");
        setLoading(false);
      });
  }, [showToast]);

  useEffect(() => {
    localStorage.setItem("restaurantTeams", JSON.stringify(savedTeams));
  }, [savedTeams]);

  const handleUserClick = (user: User) => {
    setSelectedUsers((prevSelected) => {
      const isAlreadySelected = prevSelected.some((u) => u.id === user.id);
      if (isAlreadySelected) {
        return prevSelected.filter((u) => u.id !== user.id);
      } else {
        return [...prevSelected, user];
      }
    });
  };

  const handleCreateTeam = () => {
    if (selectedUsers.length === 0) {
      showToast("Veuillez sélectionner au moins un membre.", "warning");
      return;
    }

    const defaultName = `Groupe ${savedTeams.length + 1}`;
    const finalName = teamName.trim() || defaultName;

    const newTeam: Team = {
      id: Date.now().toString(),
      name: finalName,
      members: selectedUsers,
    };

    const updatedTeams = [...savedTeams, newTeam];
    setSavedTeams(updatedTeams);

    localStorage.setItem("activeUsers", JSON.stringify(selectedUsers));
    localStorage.setItem("activeTeamId", newTeam.id);
    setActiveTeamId(newTeam.id);

    window.dispatchEvent(new Event("storage"));

    setSelectedUsers([]);
    setTeamName("");

    showToast(`Groupe "${finalName}" créé et activé ! 🚀`, "success");
  };

  const handleActivateTeam = (team: Team) => {
    if (activeTeamId === team.id) {
      localStorage.removeItem("activeUsers");
      localStorage.removeItem("activeTeamId");
      setActiveTeamId(null);
      window.dispatchEvent(new Event("storage"));
      showToast(`Groupe "${team.name}" désactivé.`, "info");
    } else {
      localStorage.setItem("activeUsers", JSON.stringify(team.members));
      localStorage.setItem("activeTeamId", team.id);
      setActiveTeamId(team.id);
      window.dispatchEvent(new Event("storage"));
      showToast(`Groupe "${team.name}" activé ! 🎯`, "success");
    }
  };

  const handleDeleteTeam = async (teamId: string) => {
    const targetTeam = savedTeams.find((t) => t.id === teamId);
    if (!targetTeam) return;

    let hasCartItems = false;
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key && key.startsWith("restaurantCart_")) {
        const cartData = localStorage.getItem(key);
        if (cartData) {
          try {
            const parsedCart = JSON.parse(cartData);
            if (Array.isArray(parsedCart) && parsedCart.length > 0) {
              hasCartItems = true;
              break;
            }
          } catch (e) {
            console.error("Erreur parsing panier local", e);
          }
        }
      }
    }

    if (hasCartItems) {
      try {
        const res = await fetch(`${API_BASE_URL}/order`);
        const orders: Order[] = await res.json(); // Utilisation stricte de Order[] au lieu de any

        const teamMemberIds = targetTeam.members.map((m) => m.id);

        const hasActiveOrder = orders.some((order: Order) => {
          const isOrderActive =
            order.status &&
            order.status !== "payée" &&
            order.status !== "annulee";
          const includesMember =
            order.user_ids &&
            order.user_ids.some((uid: string) => teamMemberIds.includes(uid));
          return isOrderActive && includesMember;
        });

        if (hasActiveOrder) {
          showToast(
            "❌ Action impossible : Une commande active contient des articles pour ce groupe.",
            "error",
          );
          return;
        }
      } catch (err) {
        console.error("Erreur vérification commandes serveur :", err);
      }
    }

    if (window.confirm("Voulez-vous vraiment supprimer ce groupe ?")) {
      const updatedTeams = savedTeams.filter((t) => t.id !== teamId);
      setSavedTeams(updatedTeams);

      if (activeTeamId === teamId) {
        localStorage.removeItem("activeUsers");
        localStorage.removeItem("activeTeamId");
        setActiveTeamId(null);
        window.dispatchEvent(new Event("storage"));
      }
      showToast("Groupe supprimé avec succès.", "info");
    }
  };

  if (loading) {
    return (
      <div className="user-loading-wrapper">
        <p className="user-loading-text">Chargement des utilisateurs...</p>
      </div>
    );
  }

  return (
    <div className="user-manager-container">
      <div className="user-header">
        <h1 className="user-title">
          👤 Gestion et Création des groupes de clients
        </h1>
      </div>

      <div className="selected-table-panel saved-teams-panel">
        <h3>🛡️ Groupes enregistrés ({savedTeams.length})</h3>
        {savedTeams.length > 0 ? (
          <div className="saved-teams-list">
            {savedTeams.map((team) => {
              const isActive = activeTeamId === team.id;
              return (
                <div
                  key={team.id}
                  className={`team-item-card ${isActive ? "active-team" : ""}`}
                >
                  <div className="team-item-info">
                    <strong className="team-item-name">
                      {team.name}{" "}
                      {isActive && (
                        <span className="team-active-label">(Activé ✓)</span>
                      )}
                    </strong>
                    <p className="team-members-text">
                      Membres :{" "}
                      {team.members
                        .map((u) => `${u.first_name} ${u.last_name}`)
                        .join(", ")}
                    </p>
                  </div>
                  <div className="team-item-actions">
                    <button
                      className={`action-btn team-activate-btn ${isActive ? "active-team-btn" : ""}`}
                      onClick={() => handleActivateTeam(team)}
                    >
                      {isActive ? "Active ✓" : "Activer"}
                    </button>
                    <button
                      className="action-btn team-delete-btn"
                      onClick={() => handleDeleteTeam(team.id)}
                    >
                      Supprimer
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <p className="empty-teams-text">Aucun groupe enregistré.</p>
        )}
      </div>

      <div className="user-header creation-header">
        <h2 className="user-title creation-title">Créer un nouveau groupe</h2>
      </div>

      <div className="tables-grid">
        {users.map((user) => {
          const isSelected = selectedUsers.some((u) => u.id === user.id);
          return (
            <div
              key={user.id}
              className={`table-card ${isSelected ? "selected" : ""}`}
              onClick={() => handleUserClick(user)}
            >
              <div className="user-card-name">
                {user.first_name} {user.last_name}
              </div>
              <div className="table-capacity">ID: {user.id}</div>
              <span
                className={`table-status ${isSelected ? "status-free" : ""}`}
              >
                {isSelected ? "Sélectionné ✓" : "Choisir"}
              </span>
            </div>
          );
        })}
      </div>

      {selectedUsers.length > 0 && (
        <div className="selected-table-panel validation-panel">
          <h3>
            ✅ Membres sélectionnés ({selectedUsers.length}) :{" "}
            {selectedUsers
              .map((u) => `${u.first_name} ${u.last_name}`)
              .join(", ")}
          </h3>
          <div className="team-input-wrapper">
            <input
              type="text"
              placeholder="Nom du groupe (ex: Table 4, VIP...)"
              value={teamName}
              onChange={(e) => setTeamName(e.target.value)}
              className="team-name-input"
            />
          </div>
          <button
            className="action-btn team-submit-btn"
            onClick={handleCreateTeam}
          >
            Enregistrer et activer le groupe
          </button>
        </div>
      )}
    </div>
  );
}

export default UserContainer;
