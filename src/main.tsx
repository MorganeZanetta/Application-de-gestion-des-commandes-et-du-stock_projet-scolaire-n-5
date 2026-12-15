import { StrictMode } from "react";
// API moderne de React 18+ pour monter l'application dans le DOM
import { createRoot } from "react-dom/client";
// Fournit le contexte de routage basé sur l'historique du navigateur (History API)
import { BrowserRouter } from "react-router-dom";
// Composant racine de l'application (extension .tsx explicite ici)
import App from "./App.tsx";
// Feuille de style importée au niveau racine (affecte globalement l'app si les règles ne sont pas scopées)
import "./pages/OrderPage.css";

// Récupère le conteneur HTML (<div id="root"></div>) et monte l'arbre React.
// Le "!" (non-null assertion) indique à TypeScript que l'élément existe forcément.
createRoot(document.getElementById("root")!).render(
  // Active des vérifications supplémentaires en développement (double rendu, détection d'effets impurs)
  <StrictMode>
    {/* Rend les hooks et composants de react-router-dom disponibles dans tout <App /> */}
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </StrictMode>,
);
