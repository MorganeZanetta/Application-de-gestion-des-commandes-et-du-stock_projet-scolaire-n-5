/* ============================================================================
   UTILITAIRE : KitchenStock.ts
   Rôle : Centralise la décrémentation du stock des ingrédients et la mise à jour
   de la disponibilité des plats (`course.availability`) lorsqu'une commande
   passe au statut "en_preparation".
   - Sérialise les opérations via une file d'attente (`stockQueue`) pour limiter
     les conflits lorsque deux groupes lancent des commandes en quasi simultané.
   - Ajoute une courte pause (`sleep`) après chaque `PATCH` afin de laisser à
     `json-server` le temps d'écrire `db.json` sur le disque sans `Failed to fetch`.
   - Vérifie et met à jour `stock_decremented` sur la commande pour éviter toute
     double décrémentation.
============================================================================ */

export interface StockOrderItem {
  id: string | number; // Identifiant du plat dans `course`
  quantity: number; // Quantité commandée de ce plat
}

export interface StockOrder {
  id: string | number; // Identifiant de la commande dans `order`
  stock_decremented?: boolean; // Indique si le stock a déjà été déduit pour cette commande
  items: StockOrderItem[];
}

interface RecipeCompositionRow {
  course_id: string | number;
  ingredient_id: string | number;
}

interface IngredientRecord {
  id: string | number;
  quantity: number | string;
}

const API_URL = "http://localhost:3001";

// File d'attente en mémoire : chaque décrémentation attend la fin de la précédente
// pour éviter que deux commandes quasi simultanées ne lisent la même quantité d'ingrédient
let stockQueue: Promise<void> = Promise.resolve();

// Petite pause (50 ms) après chaque écriture `PATCH` pour ménager `json-server`
// lors des écritures successives sur `db.json`
const sleep = (ms: number): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Exécute la décrémentation des ingrédients et la mise à jour de `course.availability`
 * pour une commande donnée.
 */
async function executeStockDecrement(order: StockOrder): Promise<void> {
  // 0. Relit la commande sur l'API pour vérifier si elle a déjà été décrémentée
  //    (par exemple si deux écrans ou deux déclenchements se suivent)
  const orderRes = await fetch(`${API_URL}/order/${order.id}`);
  if (!orderRes.ok) {
    throw new Error(
      `Impossible de relire la commande ${order.id} (HTTP ${orderRes.status})`,
    );
  }

  const latestOrder: StockOrder = await orderRes.json();
  if (latestOrder.stock_decremented) {
    return;
  }

  // Map associant : ingredientId -> quantité totale à décrémenter pour cette commande
  const usageByIngredient = new Map<string, number>();

  // 1. Cumule les quantités consommées par ingrédient sur tous les plats de la commande
  for (const item of latestOrder.items || []) {
    const qtyOrdered = Math.max(1, Number(item.quantity) || 1);
    const compRes = await fetch(
      `${API_URL}/recipe_composition?course_id=${item.id}`,
    );
    if (!compRes.ok) {
      throw new Error(
        `Échec lecture recipe_composition pour le plat ${item.id} (HTTP ${compRes.status})`,
      );
    }

    const relations: RecipeCompositionRow[] = await compRes.json();

    // Filtre strictement sur `course_id` au cas où l'API retourne des lignes non filtrées
    const matchingRelations = relations.filter(
      (rel) => String(rel.course_id) === String(item.id),
    );

    for (const rel of matchingRelations) {
      const ingId = String(rel.ingredient_id);
      usageByIngredient.set(
        ingId,
        (usageByIngredient.get(ingId) || 0) + qtyOrdered,
      );
    }
  }

  // 2. Décrémente chaque ingrédient concerné et recalcule la disponibilité des plats liés
  for (const [ingId, usedQty] of usageByIngredient.entries()) {
    const ingRes = await fetch(`${API_URL}/ingredient/${ingId}`);
    if (!ingRes.ok) {
      throw new Error(
        `Échec lecture ingrédient ${ingId} (HTTP ${ingRes.status})`,
      );
    }

    const ing: IngredientRecord = await ingRes.json();

    // Calcule le nouveau stock en plafonnant à 0 minimum
    const nextQuantity = Math.max(0, Number(ing.quantity) - usedQty);

    // Met à jour la quantité de l'ingrédient sur `json-server`
    const patchIngRes = await fetch(`${API_URL}/ingredient/${ing.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ quantity: nextQuantity }),
    });
    if (!patchIngRes.ok) {
      throw new Error(
        `Échec PATCH ingrédient ${ing.id} (HTTP ${patchIngRes.status})`,
      );
    }
    await sleep(50);

    // Récupère toutes les liaisons `recipe_composition` utilisant cet ingrédient
    const linkedCompsRes = await fetch(
      `${API_URL}/recipe_composition?ingredient_id=${ing.id}`,
    );
    if (!linkedCompsRes.ok) {
      throw new Error(
        `Échec lecture plats liés à l'ingrédient ${ing.id} (HTTP ${linkedCompsRes.status})`,
      );
    }

    const linkedComps: RecipeCompositionRow[] = await linkedCompsRes.json();

    // Déduplique les identifiants de plats (`course_id`) liés à cet ingrédient
    const courseIds = [
      ...new Set(linkedComps.map((rel) => String(rel.course_id))),
    ];

    // Pour chaque plat lié, vérifie si au moins un de ses ingrédients est à 0 ou moins
    for (const cId of courseIds) {
      const courseCompsRes = await fetch(
        `${API_URL}/recipe_composition?course_id=${cId}`,
      );
      if (!courseCompsRes.ok) {
        throw new Error(
          `Échec lecture composition du plat ${cId} (HTTP ${courseCompsRes.status})`,
        );
      }

      const courseComps: RecipeCompositionRow[] = await courseCompsRes.json();
      let hasZeroStockIngredient = false;

      for (const comp of courseComps) {
        const compIngId = String(comp.ingredient_id);
        let currentQty = 0;

        if (compIngId === String(ing.id)) {
          // Utilise directement `nextQuantity` pour l'ingrédient qu'on vient de décrémenter
          currentQty = nextQuantity;
        } else {
          // Vérifie également la quantité des autres ingrédients du même plat
          const otherIngRes = await fetch(`${API_URL}/ingredient/${compIngId}`);
          if (!otherIngRes.ok) {
            throw new Error(
              `Échec lecture ingrédient ${compIngId} pour plat ${cId} (HTTP ${otherIngRes.status})`,
            );
          }
          const otherIng: IngredientRecord = await otherIngRes.json();
          currentQty = Number(otherIng.quantity);
        }

        if (currentQty <= 0) {
          hasZeroStockIngredient = true;
          break;
        }
      }

      // Met à jour `availability` du plat (`false` si un ingrédient manque, `true` sinon)
      const patchCourseRes = await fetch(`${API_URL}/course/${cId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ availability: !hasZeroStockIngredient }),
      });
      if (!patchCourseRes.ok) {
        throw new Error(
          `Échec PATCH disponibilité plat ${cId} (HTTP ${patchCourseRes.status})`,
        );
      }
      await sleep(50);
    }
  }

  // 3. Marque la commande comme décrémentée une fois toutes les mises à jour terminées
  const patchOrderRes = await fetch(`${API_URL}/order/${latestOrder.id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ stock_decremented: true }),
  });
  if (!patchOrderRes.ok) {
    throw new Error(
      `Échec marquage stock_decremented sur commande ${latestOrder.id} (HTTP ${patchOrderRes.status})`,
    );
  }
  await sleep(50);
}

/**
 * Point d'entrée public : ajoute la décrémentation de la commande à la file
 * d'attente séquentielle pour éviter les écritures concurrentes.
 */
export function decrementStockForOrder(order: StockOrder): Promise<void> {
  stockQueue = stockQueue
    .catch(() => {
      // Permet à la file d'attente de continuer même si une précédente commande a levé une erreur
    })
    .then(() => executeStockDecrement(order));
  return stockQueue;
}
