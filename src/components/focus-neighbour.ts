/** Moves the focus to the element after this one, or else the one before, or else to `fallback`. */
export function focusNeighbour(element: Element | null, fallback: Element | null) {
  const next = element?.nextElementSibling ?? element?.previousElementSibling ?? fallback;
  if (next instanceof HTMLElement) next.focus({ preventScroll: true });
}
