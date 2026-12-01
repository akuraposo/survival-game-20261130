// The builder's palette: which recipe is selected, whether the keeper can
// afford it, and whether the ground under the mouse will take it. The world
// owns the structures themselves; this file owns the decision to place one.
import { RECIPES, TILE } from './config.js';

export function createCraft(world, player) {
  function selectedRecipe() {
    if (!player.state.placing) return null;
    return RECIPES.find((r) => r.id === player.state.placing) ?? null;
  }

  function canAfford(recipe) {
    return Object.entries(recipe.cost).every(
      ([k, v]) => (player.state.inventory[k] ?? 0) >= v,
    );
  }

  function costText(recipe) {
    return Object.entries(recipe.cost)
      .map(([k, v]) => `${v} ${k}`)
      .join(' + ');
  }

  // Is the tile under the mouse a legal building spot right now?
  function placementAt(wx, wy) {
    const recipe = selectedRecipe();
    if (!recipe) return { ok: false, reason: '' };
    if (!canAfford(recipe)) return { ok: false, reason: 'Not enough resources' };
    if (!world.isWalkablePx(wx, wy)) return { ok: false, reason: 'No building on water or sand edge' };
    if (world.structureAt(wx, wy, TILE * 0.9)) return { ok: false, reason: 'Something is already built here' };
    if (world.nodeAt(wx, wy, TILE * 0.9)) return { ok: false, reason: 'Clear the tree or rock first' };
    const lh = world.state.lighthouse;
    if (Math.hypot(wx - lh.x, wy - lh.y) < TILE * 2.4) return { ok: false, reason: 'Too close to the lighthouse' };
    return { ok: true, reason: '' };
  }

  function selectByKey(key) {
    const recipe = RECIPES.find((r) => r.key === key);
    if (!recipe) return null;
    player.startPlacing(recipe.id);
    return recipe;
  }

  function selectByIndex(index) {
    const recipe = RECIPES[index];
    if (!recipe) return null;
    player.startPlacing(recipe.id);
    return recipe;
  }

  return { selectedRecipe, canAfford, costText, placementAt, selectByKey, selectByIndex };
}
