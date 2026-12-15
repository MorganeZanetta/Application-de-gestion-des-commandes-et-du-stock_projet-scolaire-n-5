/* ============================================================================
   App Component - App.tsx
   Rôle : Composant racine de l'application. Gère la configuration du routage 
   de l'application via React Router et englobe l'application dans le ToastProvider 
   pour permettre l'affichage des notifications globales.
============================================================================ */

import { Routes, Route, Link } from "react-router-dom";
import OrderPage from "./pages/OrderPage";
import UserPage from "./pages/UserPage";
import TablePage from "./pages/TablePage";
import KitchenPage from "./pages/KitchenPage";
import ServicePage from "./pages/ServicePage";
import StockPage from "./pages/StockPage";
import ArchivePage from "./pages/ArchivePage";
import NotFoundPage from "./pages/NotFoundPage";
import ServerOfflinePage from "./pages/ServerOfflinePage";
import { ToastProvider } from "./context/ToastContext"; // 1. Import du fournisseur de Toast
import "./App.css"; // Importation de la feuille de style globale de l'application

function App() {
  return (
    /* 2. Le ToastProvider englobe tout pour que useToast() fonctionne partout */
    <ToastProvider>
      <div className="app-container">
        {/* ==================================================================
          1. BARRE DE NAVIGATION PRINCIPALE (Menu de routage)
        ================================================================== */}
        <nav className="main-nav">
          {/* Lien vers la page de sélection des utilisateurs/serveurs */}
          <Link to="/components/user" className="nav-link user">
            👽 Choix de l'utilisateur
          </Link>

          {/* Lien vers la page d'attribution et de gestion des tables */}
          <Link to="/components/table" className="nav-link table">
            🪑 Choix de la table
          </Link>

          {/* Lien vers la page principale de prise et gestion des commandes */}
          <Link to="/" className="nav-link order">
            🍲 Commande
          </Link>

          {/* Lien vers l'écran de suivi de la cuisine */}
          <Link to="/components/kitchen" className="nav-link kitchen">
            🍳 Cuisine
          </Link>

          {/* Lien vers l'écran de service et de distribution */}
          <Link to="/components/service" className="nav-link service">
            🛎️ Service
          </Link>

          {/* Lien vers le module de gestion des stocks */}
          <Link to="/components/stock" className="nav-link stock">
            📊 Stock
          </Link>

          {/* Lien vers l'historique et les archives des commandes */}
          <Link to="/components/archive" className="nav-link archive">
            💾 Archives
          </Link>
        </nav>

        {/* ==================================================================
          2. SYSTEME DE ROUTAGE (Définition des chemins / URL)
        ================================================================== */}
        <Routes>
          {/* Route racine : Page de commande par défaut */}
          <Route path="/" element={<OrderPage />} />

          {/* Route de gestion des utilisateurs */}
          <Route path="/components/user" element={<UserPage />} />

          {/* Route de gestion et d'attribution des tables */}
          <Route path="/components/table" element={<TablePage />} />

          {/* Route de l'interface cuisine */}
          <Route path="/components/kitchen" element={<KitchenPage />} />

          {/* Route de l'interface service */}
          <Route path="/components/service" element={<ServicePage />} />

          {/* Route du module de gestion des stocks */}
          <Route path="/components/stock" element={<StockPage />} />

          {/* Route de consultation des archives */}
          <Route path="/components/archive" element={<ArchivePage />} />

          {/* Route dédiée affichée lorsque le serveur backend est injoignable */}
          <Route path="/server-offline" element={<ServerOfflinePage />} />

          {/* Route 404 : Gère les URL non répertoriées (page introuvable) */}
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </div>
    </ToastProvider>
  );
}

export default App;
