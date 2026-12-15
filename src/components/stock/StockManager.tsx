/* ============================================================================
   NOM DU COMPOSANT : StockManager
   FICHIER : StockManager.tsx
   
   DESCRIPTION & RÔLE PRINCIPAL :
   - Orchestre la gestion globale et centrale des stocks d'ingrédients et de la carte des plats.
   - Implémente un mécanisme de polling (rafraîchissement automatique toutes les 3 secondes) 
     pour garantir une synchronisation temps réel multi-utilisateurs via json-server.
   - Force l'attribution d'un **ID séquentiel strict au format texte** (ex: `"52"`) 
     pour les ingrédients, les plats et les liaisons (`recipe_composition`), calculé 
     directement à partir du dernier ID numérique maximum existant en base.
   - Assure que les clés étrangères (`course_id` et `ingredient_id`) de la table 
     `recipe_composition` sont stockées au format **nombre** (`number`), s'alignant 
     parfaitement sur l'architecture initiale du fichier `db.json`.
   - Gère l'ajout, la suppression, la mise à jour des quantités en stock, et intègre 
     désormais une **fonctionnalité complète de modification des plats** (et de leur composition 
     en ingrédients) avec recalcul automatique des `dish_mapping`.
============================================================================ */

import { useEffect, useState } from "react";
import StockContainer from "./StockContainer";
import { AssetImages } from "../../constants/AssetImages";
import { useToast } from "../../context/ToastContext";
import "../../pages/StockPage.css";

// ---------------------------------------------------------------------
// 1. DÉFINITION DES INTERFACES TYPESCRIPT
// ---------------------------------------------------------------------

export interface Ingredient {
  id: string | number;
  name: string;
  quantity: number;
  unit: string;
  alert_threshold: number;
  dish_mapping: string;
}

export interface Category {
  id: string | number;
  name: string;
}

export interface Course {
  id: string | number;
  name: string;
  description?: string;
  price?: number;
  category_id?: number | string;
  image?: string;
  availability?: boolean;
}

export interface RecipeComposition {
  id: string | number;
  course_id: number;
  ingredient_id: number;
}

// ---------------------------------------------------------------------
// 2. COMPOSANT PRINCIPAL : StockManager
// ---------------------------------------------------------------------
export function StockManager() {
  const { showToast } = useToast();

  const [ingredients, setIngredients] = useState<Ingredient[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [courses, setCourses] = useState<Course[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");

  // États pour la modale d'ajout d'ingrédient
  const [isIngredientModalOpen, setIsIngredientModalOpen] = useState(false);
  const [newIngName, setNewIngName] = useState("");
  const [newIngQuantity, setNewIngQuantity] = useState<number>(0);
  const [newIngUnit, setNewIngUnit] = useState("unités");
  const [newIngThreshold, setNewIngThreshold] = useState<number>(5);
  const [selectedCourseIdsForIng, setSelectedCourseIdsForIng] = useState<
    (string | number)[]
  >([]);

  // États pour la modale de création de plat
  const [isCourseModalOpen, setIsCourseModalOpen] = useState(false);
  const [newCourseName, setNewCourseName] = useState("");
  const [newCourseDesc, setNewCourseDesc] = useState("");
  const [newCoursePrice, setNewCoursePrice] = useState<number>(10);
  const [newCourseCategoryId, setNewCourseCategoryId] = useState<
    string | number
  >("");
  const [newCourseImage, setNewCourseImage] = useState("");
  const [selectedIngredientIds, setSelectedIngredientIds] = useState<
    (string | number)[]
  >([]);

  // États pour la modale de modification de plat (Édition)
  const [isEditCourseModalOpen, setIsEditCourseModalOpen] = useState(false);
  const [editingCourseId, setEditingCourseId] = useState<
    string | number | null
  >(null);
  const [editCourseName, setEditCourseName] = useState("");
  const [editCourseDesc, setEditCourseDesc] = useState("");
  const [editCoursePrice, setEditCoursePrice] = useState<number>(10);
  const [editCourseCategoryId, setEditCourseCategoryId] = useState<
    string | number
  >("");
  const [editCourseImage, setEditCourseImage] = useState("");
  const [selectedIngredientIdsForEdit, setSelectedIngredientIdsForEdit] =
    useState<(string | number)[]>([]);

  // ---------------------------------------------------------------------
  // 3. CHARGEMENT DES DONNÉES & POLLING TEMPS RÉEL
  // ---------------------------------------------------------------------
  const fetchData = async () => {
    try {
      const [ingRes, catRes, courseRes] = await Promise.all([
        fetch("http://localhost:3001/ingredient"),
        fetch("http://localhost:3001/category"),
        fetch("http://localhost:3001/course"),
      ]);

      const ingData = await ingRes.json();
      const catData = await catRes.json();
      const courseData = await courseRes.json();

      setIngredients(ingData);
      setCategories(catData);
      setCourses(courseData);

      if (catData.length > 0 && !newCourseCategoryId) {
        setNewCourseCategoryId(catData[0].id);
      }
      setLoading(false);
    } catch (err) {
      console.error(
        "Erreur lors du chargement des données de stock/carte :",
        err,
      );
      showToast("Erreur de connexion avec le serveur des stocks.", "error");
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
    const interval = setInterval(() => {
      fetchData();
    }, 3000);
    return () => clearInterval(interval);
  }, []);

  // ---------------------------------------------------------------------
  // 4. GESTION DES STOCKS & MISE À JOUR EN CASCADE DES PLATS
  // ---------------------------------------------------------------------
  const handleUpdateQuantity = async (id: string | number, delta: number) => {
    const currentIng = ingredients.find((ing) => String(ing.id) === String(id));
    if (!currentIng) return;

    const newQuantity = Math.max(0, Number(currentIng.quantity) + delta);

    // Mise à jour optimiste de l'interface locale
    setIngredients((prev) =>
      prev.map((ing) =>
        String(ing.id) === String(id) ? { ...ing, quantity: newQuantity } : ing,
      ),
    );

    try {
      // Mise à jour de la quantité en base (PATCH)
      await fetch(`http://localhost:3001/ingredient/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ quantity: newQuantity }),
      });

      // Vérification en cascade de la disponibilité des plats liés
      const recipeRes = await fetch(
        `http://localhost:3001/recipe_composition?ingredient_id=${id}`,
      );
      const relations = await recipeRes.json();

      for (const relation of relations) {
        const courseId = relation.course_id;
        const compRes = await fetch(
          `http://localhost:3001/recipe_composition?course_id=${courseId}`,
        );
        const allRelationsForCourse = await compRes.json();

        let hasZeroStockIngredient = false;
        for (const rel of allRelationsForCourse) {
          let qtyToCheck = 0;
          if (String(rel.ingredient_id) === String(id)) {
            qtyToCheck = newQuantity;
          } else {
            const ingRes = await fetch(
              `http://localhost:3001/ingredient/${rel.ingredient_id}`,
            );
            const otherIng = await ingRes.json();
            qtyToCheck = Number(otherIng.quantity);
          }

          if (qtyToCheck === 0) {
            hasZeroStockIngredient = true;
            break;
          }
        }

        const newAvailability = !hasZeroStockIngredient;
        await fetch(`http://localhost:3001/course/${courseId}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ availability: newAvailability }),
        });
      }
    } catch (err) {
      console.error(
        "Erreur lors de la mise à jour de la quantité ou des plats :",
        err,
      );
      showToast("Erreur lors de la mise à jour des stocks.", "error");
      fetchData();
    }
  };

  // ---------------------------------------------------------------------
  // 5. SUPPRESSIONS SÉCURISÉES (Ingrédients & Plats)
  // ---------------------------------------------------------------------
  const handleDeleteIngredient = async (id: string | number, name: string) => {
    const confirmDelete = window.confirm(
      `Voulez-vous vraiment supprimer l'ingrédient "${name}" des stocks ?`,
    );
    if (!confirmDelete) return;

    setIngredients((prev) =>
      prev.filter((ing) => String(ing.id) !== String(id)),
    );

    try {
      await fetch(`http://localhost:3001/ingredient/${id}`, {
        method: "DELETE",
      });
      showToast(`Ingrédient "${name}" supprimé avec succès.`, "info");
    } catch (err) {
      console.error("Erreur lors de la suppression de l'ingrédient :", err);
      showToast("Impossible de supprimer l'ingrédient.", "error");
      fetchData();
    }
  };

  const handleDeleteCourse = async (id: string | number, name: string) => {
    const confirmDelete = window.confirm(
      `Voulez-vous vraiment supprimer le plat "${name}" de la carte ?`,
    );
    if (!confirmDelete) return;

    setCourses((prev) => prev.filter((c) => String(c.id) !== String(id)));

    try {
      await fetch(`http://localhost:3001/course/${id}`, {
        method: "DELETE",
      });

      const recipeRes = await fetch(
        `http://localhost:3001/recipe_composition?course_id=${id}`,
      );
      const relations = await recipeRes.json();

      for (const relation of relations) {
        await fetch(`http://localhost:3001/recipe_composition/${relation.id}`, {
          method: "DELETE",
        });
      }

      // Mise à jour globale des mappings d'ingrédients après suppression du plat
      await refreshAllIngredientMappings();

      fetchData();
      showToast(`Le plat "${name}" a été supprimé avec succès.`, "success");
    } catch (err) {
      console.error("Erreur lors de la suppression du plat :", err);
      showToast("Erreur lors de la suppression du plat.", "error");
      fetchData();
    }
  };

  // Fonction utilitaire globale pour recalculer et synchroniser les dish_mappings de tous les ingrédients
  const refreshAllIngredientMappings = async () => {
    try {
      const [ingRes, compRes, courseRes] = await Promise.all([
        fetch("http://localhost:3001/ingredient"),
        fetch("http://localhost:3001/recipe_composition"),
        fetch("http://localhost:3001/course"),
      ]);

      const allIngs: Ingredient[] = await ingRes.json();
      const allComps: RecipeComposition[] = await compRes.json();
      const allCourses: Course[] = await courseRes.json();

      for (const ing of allIngs) {
        const linkedCourseIds = allComps
          .filter((c) => String(c.ingredient_id) === String(ing.id))
          .map((c) => String(c.course_id));

        const linkedCourseNames = allCourses
          .filter((c) => linkedCourseIds.includes(String(c.id)))
          .map((c) => c.name);

        const newMapping =
          linkedCourseNames.length > 0
            ? linkedCourseNames.join(", ")
            : "Aucun plat spécifique";

        await fetch(`http://localhost:3001/ingredient/${ing.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ dish_mapping: newMapping }),
        });
      }
    } catch (err) {
      console.error(
        "Erreur lors de la mise à jour globale des mappings :",
        err,
      );
    }
  };

  // ---------------------------------------------------------------------
  // 6. AJOUTS AVEC ID SÉQUENTIEL STRICT (Chîne pour l'ID, Nombres pour les FK)
  // ---------------------------------------------------------------------
  const handleAddIngredientSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!newIngName.trim()) {
      showToast("Veuillez renseigner un nom d'ingrédient.", "warning");
      return;
    }

    try {
      // A. Calcul de l'ID séquentiel de l'ingrédient (ex: "52")
      const existingNumericIds = ingredients
        .map((i) => parseInt(String(i.id), 10))
        .filter((n) => !isNaN(n));
      const nextNumericId =
        existingNumericIds.length > 0 ? Math.max(...existingNumericIds) + 1 : 1;
      const targetIdString = String(nextNumericId);

      const selectedCourseNames = courses
        .filter((c) =>
          selectedCourseIdsForIng.map(String).includes(String(c.id)),
        )
        .map((c) => c.name)
        .join(", ");

      const newIngredient = {
        id: targetIdString,
        name: newIngName,
        quantity: Number(newIngQuantity),
        unit: newIngUnit,
        alert_threshold: Number(newIngThreshold),
        dish_mapping:
          selectedCourseNames.trim() !== ""
            ? selectedCourseNames
            : "Aucun plat spécifique",
      };

      const res = await fetch("http://localhost:3001/ingredient", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(newIngredient),
      });

      // B. Création des relations recipe_composition avec IDs séquentiels et FKs numériques
      if (res.ok && selectedCourseIdsForIng.length > 0) {
        const compRes = await fetch("http://localhost:3001/recipe_composition");
        const existingComps: RecipeComposition[] = await compRes.json();

        let currentMaxId = existingComps.reduce((max, c) => {
          const num = parseInt(String(c.id), 10);
          return !isNaN(num) && num > max ? num : max;
        }, 0);

        for (const courseId of selectedCourseIdsForIng) {
          const targetCourse = courses.find(
            (c) => String(c.id) === String(courseId),
          );
          if (!targetCourse) continue;

          currentMaxId++; // Incrémentation à la suite exacte du dernier ID

          await fetch("http://localhost:3001/recipe_composition", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              id: String(currentMaxId),
              course_id: Number(targetCourse.id),
              ingredient_id: Number(targetIdString),
            }),
          });
        }
      }

      setNewIngName("");
      setNewIngQuantity(0);
      setNewIngUnit("unités");
      setNewIngThreshold(5);
      setSelectedCourseIdsForIng([]);
      setIsIngredientModalOpen(false);
      await fetchData();
      showToast("Ingrédient ajouté et lié aux plats avec succès !", "success");
    } catch (err) {
      console.error("Erreur lors de l'ajout de l'ingrédient :", err);
      showToast("Erreur lors de l'ajout de l'ingrédient.", "error");
    }
  };

  const handleAddCourseSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCourseName.trim()) {
      showToast("Veuillez donner un nom au plat.", "warning");
      return;
    }

    try {
      // A. Calcul de l'ID séquentiel du plat (ex: "37")
      const existingCourseNumericIds = courses
        .map((c) => parseInt(String(c.id), 10))
        .filter((n) => !isNaN(n));
      const nextCourseNumber =
        existingCourseNumericIds.length > 0
          ? Math.max(...existingCourseNumericIds) + 1
          : 1;
      const targetCourseIdString = String(nextCourseNumber);

      const formattedImagePath = newCourseImage.startsWith("/")
        ? newCourseImage
        : `/src/assets/images/${newCourseImage}`;

      const coursePayload = {
        id: targetCourseIdString,
        name: newCourseName,
        description: newCourseDesc,
        price: Number(newCoursePrice),
        category_id: Number(newCourseCategoryId),
        image: formattedImagePath,
        availability: true,
      };

      const courseRes = await fetch("http://localhost:3001/course", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(coursePayload),
      });

      // B. Création des relations recipe_composition et mise à jour dynamique du dish_mapping
      if (courseRes.ok && selectedIngredientIds.length > 0) {
        const compRes = await fetch("http://localhost:3001/recipe_composition");
        const existingComps: RecipeComposition[] = await compRes.json();

        let currentMaxId = existingComps.reduce((max, c) => {
          const num = parseInt(String(c.id), 10);
          return !isNaN(num) && num > max ? num : max;
        }, 0);

        for (const ingId of selectedIngredientIds) {
          currentMaxId++;

          await fetch("http://localhost:3001/recipe_composition", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              id: String(currentMaxId),
              course_id: Number(targetCourseIdString),
              ingredient_id: Number(ingId),
            }),
          });
        }

        await refreshAllIngredientMappings();
      }

      setNewCourseName("");
      setNewCourseDesc("");
      setNewCoursePrice(10);
      setNewCourseImage("");
      setSelectedIngredientIds([]);
      setIsCourseModalOpen(false);
      await fetchData();
      showToast(
        "Plat créé avec succès, image liée et stocks connectés ! 🚀",
        "success",
      );
    } catch (err) {
      console.error("Erreur lors de la création du plat :", err);
      showToast("Erreur lors de la création du plat.", "error");
    }
  };

  // ---------------------------------------------------------------------
  // 7. MODIFICATION D'UN PLAT EXISTANT & DE SA COMPOSITION
  // ---------------------------------------------------------------------
  const handleOpenEditCourseModal = async (course: Course) => {
    setEditingCourseId(course.id);
    setEditCourseName(course.name);
    setEditCourseDesc(course.description || "");
    setEditCoursePrice(course.price || 10);
    setEditCourseCategoryId(
      course.category_id || (categories[0] ? categories[0].id : ""),
    );
    setEditCourseImage(course.image || "");

    try {
      // Récupérer les liaisons actuelles pour pré-cocher les ingrédients correspondants
      const res = await fetch(
        `http://localhost:3001/recipe_composition?course_id=${course.id}`,
      );
      const relations = await res.json();
      const linkedIngredientIds = relations.map(
        (rel: any) => rel.ingredient_id,
      );
      setSelectedIngredientIdsForEdit(linkedIngredientIds);

      await fetchData();
      setIsEditCourseModalOpen(true);
    } catch (err) {
      console.error("Erreur lors du chargement des détails du plat :", err);
      showToast("Impossible de charger les détails du plat.", "error");
    }
  };

  const handleEditIngredientCheckboxChange = (ingId: string | number) => {
    const idStr = String(ingId);
    setSelectedIngredientIdsForEdit((prev) =>
      prev.map(String).includes(idStr)
        ? prev.filter((id) => String(id) !== idStr)
        : [...prev, idStr],
    );
  };

  const handleEditCourseSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCourseId) return;

    try {
      const formattedImagePath = editCourseImage.startsWith("/")
        ? editCourseImage
        : `/src/assets/images/${editCourseImage}`;

      // 1. Mise à jour des informations générales du plat (PATCH)
      await fetch(`http://localhost:3001/course/${editingCourseId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: editCourseName,
          description: editCourseDesc,
          price: Number(editCoursePrice),
          category_id: Number(editCourseCategoryId),
          image: formattedImagePath,
        }),
      });

      // 2. Suppression des anciennes relations de recette pour ce plat
      const oldRes = await fetch(
        `http://localhost:3001/recipe_composition?course_id=${editingCourseId}`,
      );
      const oldRelations = await oldRes.json();
      for (const rel of oldRelations) {
        await fetch(`http://localhost:3001/recipe_composition/${rel.id}`, {
          method: "DELETE",
        });
      }

      // 3. Récupération du max ID actuel pour recréer les nouvelles liaisons séquentiellement
      const compRes = await fetch("http://localhost:3001/recipe_composition");
      const existingComps: RecipeComposition[] = await compRes.json();
      let currentMaxId = existingComps.reduce((max, c) => {
        const num = parseInt(String(c.id), 10);
        return !isNaN(num) && num > max ? num : max;
      }, 0);

      // 4. Création des nouvelles liaisons avec les IDs séquentiels (string) et FKs numériques
      for (const ingId of selectedIngredientIdsForEdit) {
        currentMaxId++;

        await fetch("http://localhost:3001/recipe_composition", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            id: String(currentMaxId),
            course_id: Number(editingCourseId),
            ingredient_id: Number(ingId),
          }),
        });
      }

      // 5. Recalcul global et synchronisation des dish_mappings de tous les ingrédients
      await refreshAllIngredientMappings();

      setIsEditCourseModalOpen(false);
      await fetchData();
      showToast("Plat et composition modifiés avec succès ! 🚀", "success");
    } catch (err) {
      console.error("Erreur lors de la modification du plat :", err);
      showToast("Erreur lors de la modification du plat.", "error");
    }
  };

  // ---------------------------------------------------------------------
  // 8. GESTION DES CHECKBOXES DE SÉLECTION
  // ---------------------------------------------------------------------
  const handleCheckboxChange = (ingId: string | number) => {
    const idStr = String(ingId);
    setSelectedIngredientIds((prev) =>
      prev.includes(idStr)
        ? prev.filter((id) => String(id) !== idStr)
        : [...prev, idStr],
    );
  };

  const handleCourseCheckboxChangeForIng = (courseId: string | number) => {
    const idStr = String(courseId);
    setSelectedCourseIdsForIng((prev) =>
      prev.includes(idStr)
        ? prev.filter((id) => String(id) !== idStr)
        : [...prev, idStr],
    );
  };

  if (loading) {
    return (
      <div className="stock-loading-wrapper">
        <p className="stock-loading-text">
          Chargement des stocks et de la carte...
        </p>
      </div>
    );
  }

  const filteredIngredients = ingredients.filter((ing) =>
    ing.name.toLowerCase().includes(searchTerm.toLowerCase()),
  );

  return (
    <div className="stock-manager-container">
      {/* En-tête de la page */}
      <header className="stock-header">
        <h1 className="stock-title">🧪 Gestion des Stocks & de la Carte</h1>
        <div className="stock-header-actions">
          <button
            onClick={() => setIsIngredientModalOpen(true)}
            className="modal-action-btn validate-btn"
          >
            ➕ Nouvel Ingrédient
          </button>
          <button
            onClick={() => setIsCourseModalOpen(true)}
            className="modal-action-btn validate-btn"
          >
            🍔 Nouveau Plat
          </button>
        </div>
      </header>

      {/* Barre de recherche */}
      <div className="stock-search-wrapper">
        <input
          type="text"
          placeholder="Rechercher un ingrédient ou un plat associé..."
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          className="stock-search-input"
        />
      </div>

      {/* Affichage du conteneur de stock */}
      <StockContainer
        ingredients={filteredIngredients}
        onUpdateQuantity={handleUpdateQuantity}
        onDeleteIngredient={handleDeleteIngredient}
      />

      {/* Section des plats actuels */}
      <div className="stock-courses-section">
        <h2 className="stock-courses-section-title">
          🍔 Plats Actuels sur la Carte
        </h2>
        {courses.length === 0 ? (
          <p className="stock-courses-empty">Aucun plat enregistré.</p>
        ) : (
          <div className="stock-courses-grid">
            {courses.map((course) => (
              <div key={course.id} className="stock-course-item-card">
                <span className="stock-course-item-name">{course.name}</span>
                <div className="stock-course-actions">
                  {/* Bouton pour ouvrir la modale de modification */}
                  <button
                    onClick={() => handleOpenEditCourseModal(course)}
                    className="stock-course-edit-btn"
                    title="Modifier ce plat et ses ingrédients"
                  >
                    ✏️
                  </button>
                  {/* Bouton de suppression */}
                  <button
                    onClick={() => handleDeleteCourse(course.id, course.name)}
                    className="stock-course-delete-btn"
                    title="Supprimer ce plat"
                  >
                    🗑️
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* MODALE 1 : AJOUT D'INGRÉDIENT */}
      {isIngredientModalOpen && (
        <div className="cart-modal-overlay">
          <div className="cart-modal-content stock-modal-box">
            <div className="cart-modal-header">
              <h2>➕ Ajouter un Ingrédient</h2>
              <button
                className="close-modal-btn"
                onClick={() => setIsIngredientModalOpen(false)}
              >
                &times;
              </button>
            </div>
            <form
              onSubmit={handleAddIngredientSubmit}
              className="cart-modal-body"
            >
              <div className="form-group">
                <label>Nom de l'ingrédient :</label>
                <input
                  type="text"
                  value={newIngName}
                  onChange={(e) => setNewIngName(e.target.value)}
                  placeholder="Ex: Tomates fraîches"
                  required
                />
              </div>
              <div className="form-row">
                <div className="form-group">
                  <label>Quantité initiale :</label>
                  <input
                    type="number"
                    value={newIngQuantity}
                    onChange={(e) => setNewIngQuantity(Number(e.target.value))}
                    min="0"
                    required
                  />
                </div>
                <div className="form-group">
                  <label>Unité :</label>
                  <select
                    value={newIngUnit}
                    onChange={(e) => setNewIngUnit(e.target.value)}
                  >
                    <option value="unités">unités</option>
                    <option value="kg">kg</option>
                    <option value="g">g</option>
                    <option value="L">L</option>
                    <option value="cl">cl</option>
                  </select>
                </div>
              </div>
              <div className="form-group">
                <label>Seuil d'alerte critique :</label>
                <input
                  type="number"
                  value={newIngThreshold}
                  onChange={(e) => setNewIngThreshold(Number(e.target.value))}
                  min="0"
                  required
                />
              </div>

              <div className="form-group">
                <label>
                  <strong>Associer aux plats existants (Mapping) :</strong>
                </label>
                <div className="checkbox-scroll-container">
                  {courses.length === 0 ? (
                    <p className="checkbox-empty-text">
                      Aucun plat disponible pour le moment.
                    </p>
                  ) : (
                    courses.map((course) => {
                      const courseIdStr = String(course.id);
                      const isChecked = selectedCourseIdsForIng
                        .map(String)
                        .includes(courseIdStr);
                      return (
                        <div
                          key={course.id}
                          className="checkbox-item-row checkbox-item-row--clickable"
                          onClick={() =>
                            handleCourseCheckboxChangeForIng(course.id)
                          }
                        >
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={() => {}}
                          />
                          <span className="checkbox-label-text">
                            {course.name}
                          </span>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>

              <div className="cart-modal-footer">
                <button
                  type="button"
                  onClick={() => setIsIngredientModalOpen(false)}
                  className="action-btn cancel-btn"
                >
                  Annuler
                </button>
                <button type="submit" className="action-btn submit-btn">
                  Enregistrer l'ingrédient
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODALE 2 : CRÉATION DE PLAT */}
      {isCourseModalOpen && (
        <div className="cart-modal-overlay">
          <div className="cart-modal-content stock-modal-box large">
            <div className="cart-modal-header">
              <h2>🍔 Créer un Nouveau Plat & Lier ses Stocks</h2>
              <button
                className="close-modal-btn"
                onClick={() => setIsCourseModalOpen(false)}
              >
                &times;
              </button>
            </div>
            <form onSubmit={handleAddCourseSubmit} className="cart-modal-body">
              <div className="form-group">
                <label>Nom du plat :</label>
                <input
                  type="text"
                  value={newCourseName}
                  onChange={(e) => setNewCourseName(e.target.value)}
                  placeholder="Ex: Cheeseburger Deluxe"
                  required
                />
              </div>
              <div className="form-group">
                <label>Description :</label>
                <textarea
                  value={newCourseDesc}
                  onChange={(e) => setNewCourseDesc(e.target.value)}
                  placeholder="Ex: Pain brioché, steak haché, cheddar fondant..."
                />
              </div>
              <div className="form-row">
                <div className="form-group">
                  <label>Prix (€) :</label>
                  <input
                    type="number"
                    step="0.01"
                    value={newCoursePrice}
                    onChange={(e) => setNewCoursePrice(Number(e.target.value))}
                    min="0"
                    required
                  />
                </div>
                <div className="form-group">
                  <label>Catégorie :</label>
                  <select
                    value={newCourseCategoryId}
                    onChange={(e) => setNewCourseCategoryId(e.target.value)}
                  >
                    {categories.map((cat) => (
                      <option key={cat.id} value={cat.id}>
                        {cat.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="form-group">
                <label>Image du plat (Dossier src/assets) :</label>
                <select
                  value={newCourseImage}
                  onChange={(e) => setNewCourseImage(e.target.value)}
                  required
                >
                  <option value="" disabled>
                    -- Choisir une image dans assets --
                  </option>
                  {AssetImages.map((img) => (
                    <option key={img.filename} value={img.filename}>
                      {img.label} ({img.filename})
                    </option>
                  ))}
                </select>
                <span className="form-help-text">
                  L'image sélectionnée doit être préalablement présente dans
                  votre dossier `src/assets/`.
                </span>
              </div>

              <div className="form-group">
                <label>
                  <strong>
                    Sélectionner les ingrédients nécessaires (Recette) :
                  </strong>
                </label>
                <div className="checkbox-scroll-container">
                  {ingredients.map((ing) => {
                    const ingIdStr = String(ing.id);
                    const isChecked = selectedIngredientIds
                      .map(String)
                      .includes(ingIdStr);
                    return (
                      <div
                        key={ing.id}
                        className="checkbox-item-row checkbox-item-row--clickable"
                        onClick={() => handleCheckboxChange(ing.id)}
                      >
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => {}}
                        />
                        <span className="checkbox-label-text">
                          {ing.name} (Stock actuel : {ing.quantity} {ing.unit})
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="cart-modal-footer">
                <button
                  type="button"
                  onClick={() => setIsCourseModalOpen(false)}
                  className="action-btn cancel-btn"
                >
                  Annuler
                </button>
                <button type="submit" className="action-btn submit-btn">
                  Créer le plat & lier les stocks
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODALE 3 : MODIFICATION DE PLAT (ÉDITION) */}
      {isEditCourseModalOpen && (
        <div className="cart-modal-overlay">
          <div className="cart-modal-content stock-modal-box large">
            <div className="cart-modal-header">
              <h2>✏️ Modifier le Plat & ses Ingrédients</h2>
              <button
                className="close-modal-btn"
                onClick={() => setIsEditCourseModalOpen(false)}
              >
                &times;
              </button>
            </div>
            <form onSubmit={handleEditCourseSubmit} className="cart-modal-body">
              <div className="form-group">
                <label>Nom du plat :</label>
                <input
                  type="text"
                  value={editCourseName}
                  onChange={(e) => setEditCourseName(e.target.value)}
                  required
                />
              </div>
              <div className="form-group">
                <label>Description :</label>
                <textarea
                  value={editCourseDesc}
                  onChange={(e) => setEditCourseDesc(e.target.value)}
                />
              </div>
              <div className="form-row">
                <div className="form-group">
                  <label>Prix (€) :</label>
                  <input
                    type="number"
                    step="0.01"
                    value={editCoursePrice}
                    onChange={(e) => setEditCoursePrice(Number(e.target.value))}
                    min="0"
                    required
                  />
                </div>
                <div className="form-group">
                  <label>Catégorie :</label>
                  <select
                    value={editCourseCategoryId}
                    onChange={(e) => setEditCourseCategoryId(e.target.value)}
                  >
                    {categories.map((cat) => (
                      <option key={cat.id} value={cat.id}>
                        {cat.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="form-group">
                <label>Image du plat :</label>
                <select
                  value={editCourseImage}
                  onChange={(e) => setEditCourseImage(e.target.value)}
                  required
                >
                  <option value="" disabled>
                    -- Choisir une image dans assets --
                  </option>
                  {AssetImages.map((img) => (
                    <option key={img.filename} value={img.filename}>
                      {img.label} ({img.filename})
                    </option>
                  ))}
                </select>
              </div>

              <div className="form-group">
                <label>
                  <strong>Modifier les ingrédients nécessaires :</strong>
                </label>
                <div className="checkbox-scroll-container">
                  {ingredients.map((ing) => {
                    const ingIdStr = String(ing.id);
                    const isChecked = selectedIngredientIdsForEdit
                      .map(String)
                      .includes(ingIdStr);
                    return (
                      <div
                        key={ing.id}
                        className="checkbox-item-row checkbox-item-row--clickable"
                        onClick={() =>
                          handleEditIngredientCheckboxChange(ing.id)
                        }
                      >
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => {}}
                        />
                        <span className="checkbox-label-text">
                          {ing.name} (Stock : {ing.quantity} {ing.unit})
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="cart-modal-footer">
                <button
                  type="button"
                  onClick={() => setIsEditCourseModalOpen(false)}
                  className="action-btn cancel-btn"
                >
                  Annuler
                </button>
                <button type="submit" className="action-btn submit-btn">
                  Enregistrer les modifications
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default StockManager;
