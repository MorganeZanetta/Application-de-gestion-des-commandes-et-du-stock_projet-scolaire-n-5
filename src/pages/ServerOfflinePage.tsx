/* ============================================================================
   NOM DE LA PAGE : ServerOfflinePage
   FICHIER : src/pages/ServerOfflinePage.tsx
   Rôle : Page dédiée associée à la route de secours lorsqu'une redirection
   survient suite à un échec de connexion au serveur backend.
   - Encapsule le composant ServerOffline dans le conteneur de page.
   - Applique ServerOfflinePage.css sans style en ligne ni typage any.
============================================================================ */

// Hook de navigation React Router pour gérer les redirections côté client
import { useNavigate } from "react-router-dom";
// Feuille de style dédiée à la page et à sa carte d'erreur
import "./ServerOfflinePage.css";
// Composant d'affichage du message d'erreur et des boutons d'action
import { ServerOffline } from "../components/error/ServerOffline";

// Propriétés optionnelles de configuration de la page
interface ServerOfflinePageProps {
  serverUrl?: string; // URL affichée dans le message d'erreur
  retryPath?: string; // Route de destination lors du clic sur "Réessayer la connexion"
}

export function ServerOfflinePage({
  serverUrl = "http://localhost:3001",
  retryPath = "/",
}: ServerOfflinePageProps) {
  // Instance de navigation pour rediriger sans empiler l'entrée d'erreur dans l'historique
  const navigate = useNavigate();

  // Redirige vers la route cible (par défaut l'accueil "/") pour retenter l'accès
  const handleRetry = () => {
    navigate(retryPath, { replace: true });
  };

  // Force un rechargement complet de la page courante
  const handleReload = () => {
    window.location.reload();
  };

  return (
    /* Conteneur principal pleine hauteur centrant le composant ServerOffline */
    <main className="server-offline-page">
      <ServerOffline
        serverUrl={serverUrl}
        onRetry={handleRetry}
        onReload={handleReload}
      />
    </main>
  );
}

export default ServerOfflinePage;
