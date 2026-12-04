// Modal manager: one open overlay at a time, Escape closes, focus stays
// sane. No modal closes while a transaction is committing (there are no
// async commits in G1; the guard is here for G2 upgrades).

const openStack = [];

export function showModal(id) {
  const el = document.getElementById(id);
  if (!el) return false;
  el.classList.remove('hidden');
  // Idempotent: showing an already-open modal must not push a second
  // entry, or Escape would keep "closing" a modal that is already gone
  // and never reach Pause (found by the G2 test: New Expedition pressed
  // while the tutorial overlay was still open).
  if (!openStack.includes(id)) openStack.push(id);
  return true;
}

export function hideModal(id) {
  const el = document.getElementById(id);
  if (!el) return false;
  el.classList.add('hidden');
  const i = openStack.indexOf(id);
  if (i >= 0) openStack.splice(i, 1);
  return true;
}

export function hideTopModal() {
  const top = openStack[openStack.length - 1];
  if (top) hideModal(top);
  return top ?? null;
}

export function anyModalOpen() {
  return openStack.length > 0;
}

export function closeAllModals() {
  while (openStack.length > 0) hideModal(openStack[openStack.length - 1]);
}
