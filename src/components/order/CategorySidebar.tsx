/* ============================================================================
   NOM DU COMPOSANT : CategorySidebar
   FICHIER : CategorySidebar.tsx

   RÔLE :
   Affiche la barre latérale de navigation permettant de filtrer ou choisir
   une catégorie de plats / articles sur la page des commandes.

   FONCTIONNALITÉS :
   - Affichage de la liste des catégories (`id`, `name`, `color`) reçues via
     les props depuis le composant parent (ex. : `DishSelector`).
   - Mise en surbrillance visuelle de la catégorie active grâce à l'application
     conditionnelle de la classe CSS `active-category` lorsque
     `selectedCategoryId === cat.id`.
   - Personnalisation dynamique de la bordure gauche de chaque élément de
     liste via `borderLeftColor` à partir de `cat.color`.
   - Notification du composant parent au clic sur une catégorie via le
     callback `onSelectCategory(cat.id)`.
============================================================================ */

// Importation de la feuille de style CSS dédiée à la page des commandes pour styliser la barre latérale
import "../../pages/OrderPage.css";

// --- DÉFINITION DE L'INTERFACE CATEGORY ---
// Cette interface décrit la structure d'un objet "Catégorie" dans l'application
interface Category {
  id: string; // Identifiant unique de la catégorie (ex: "1", "2" sous forme de chaîne de caractères)
  name: string; // Nom textuel affiché pour la catégorie (ex: "Fruits & Légumes")
  color?: string; // Couleur optionnelle (code hexadécimal) utilisée pour personnaliser la bordure visuelle
}

// --- DÉFINITION DE L'INTERFACE DES PROPS DU COMPOSANT ---
// Cette interface liste toutes les données et fonctions que ce composant enfant s'attend à recevoir de son parent (DishSelector)
interface CategorySidebarProps {
  categories: Category[]; // Tableau contenant la liste complète de toutes les catégories à afficher
  selectedCategoryId: string | null; // ID de la catégorie actuellement sélectionnée (ou null si aucune n'est sélectionnée)
  onSelectCategory: (id: string) => void; // Fonction de callback appelée lorsqu'on clique sur une catégorie pour changer la sélection
}

// --- COMPOSANT PRINCIPAL CategorySidebar ---
// Composant fonctionnel qui affiche la barre latérale de navigation par catégories
export function CategorySidebar({
  categories, // Récupération de la prop 'categories'
  selectedCategoryId, // Récupération de la prop 'selectedCategoryId'
  onSelectCategory, // Récupération de la prop 'onSelectCategory'
}: CategorySidebarProps) {
  return (
    // Balise HTML sémantique <aside> représentant une section de la page liée au contenu principal (ici, la barre latérale)
    <aside className="category-sidebar">
      {/* Titre principal de la barre latérale */}
      <h3>Catégories</h3>

      {/* Liste non ordonnée qui va contenir les différents boutons/éléments de catégories */}
      <ul>
        {/* On parcourt le tableau 'categories' grâce à .map() pour transformer chaque objet catégorie en élément HTML <li> */}
        {categories.map((cat) => (
          <li
            key={cat.id} // Clé unique obligatoire en React pour identifier chaque élément de la liste de manière optimale
            // Événement au clic : déclenche la fonction transmise par le parent en lui passant l'ID de la catégorie cliquée
            onClick={() => onSelectCategory(cat.id)}
            // Gestion dynamique de la classe CSS :
            // Si l'ID de la catégorie en cours (cat.id) correspond à l'ID sélectionné (selectedCategoryId),
            // on applique la classe "active-category" pour la mettre en surbrillance, sinon on met une chaîne vide ""
            className={selectedCategoryId === cat.id ? "active-category" : ""}
            // Application d'un style en ligne (inline) pour colorer dynamiquement la bordure gauche avec la couleur de la catégorie
            style={{ borderLeftColor: cat.color }}
          >
            {/* Affichage du nom textuel de la catégorie à l'intérieur de l'élément de liste */}
            {cat.name}
          </li>
        ))}
      </ul>
    </aside>
  );
}

// Exportation par défaut du composant pour pouvoir l'importer facilement dans d'autres fichiers (comme DishSelector)
export default CategorySidebar;
