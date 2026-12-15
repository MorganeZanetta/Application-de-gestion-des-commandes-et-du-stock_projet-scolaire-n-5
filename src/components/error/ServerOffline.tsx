/* ============================================================================
   NOM DU COMPOSANT : ServerOffline
   FICHIER : src/components/error/ServerOffline.tsx
   Rôle : Affiche l'interface d'alerte lorsque l'application ne peut pas
   établir de connexion avec le serveur backend (ex. : json-server arrêté).
   - Respect strict du CSS externe (zéro style en ligne).
   - Typage TypeScript explicite (zéro any).
============================================================================ */

// Importation de la feuille de style partagée avec la page hors ligne
import "../../pages/ServerOfflinePage.css";

// Définition des propriétés acceptées par le composant d'erreur
interface ServerOfflineProps {
  serverUrl?: string; // URL du serveur ciblé (par défaut http://localhost:3001)
  onRetry?: () => void; // Callback déclenché pour retenter l'accès à l'application
  onReload?: () => void; // Callback déclenché pour recharger complètement la page
}

export function ServerOffline({
  serverUrl = "http://localhost:3001",
  onRetry,
  onReload,
}: ServerOfflineProps) {
  return (
    /* Bloc principal signalant l'échec de connexion aux technologies d'assistance */
    <section className="server-offline-card" role="alert" aria-live="assertive">
      {/* Badge visuel indiquant l'état d'erreur */}
      <span className="server-offline-badge">Connexion impossible</span>

      {/* Titre principal expliquant le blocage */}
      <h1 className="server-offline-title">
        Impossible de se connecter au serveur
      </h1>

      {/* Message détaillant l'URL non joignable et la vérification à effectuer */}
      <p className="server-offline-message">
        L&apos;application n&apos;arrive pas à se connecter au serveur sur{" "}
        <code>{serverUrl}</code>. Vérifiez que le serveur est bien démarré.
      </p>

      {/* Zone d'actions : rendue uniquement si au moins un handler est fourni */}
      <div className="server-offline-actions">
        {/* Bouton de nouvelle tentative de connexion / redirection */}
        {onRetry && (
          <button
            type="button"
            className="server-offline-btn primary"
            onClick={onRetry}
          >
            Réessayer la connexion
          </button>
        )}

        {/* Bouton de rechargement complet de la fenêtre */}
        {onReload && (
          <button
            type="button"
            className="server-offline-btn secondary"
            onClick={onReload}
          >
            Recharger la page
          </button>
        )}
      </div>
    </section>
  );
}

export default ServerOffline;
