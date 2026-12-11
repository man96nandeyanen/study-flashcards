/* Treat public flashcards as selectable text on desktop mice.
   Mouse clicks do not flip the card: use the dedicated flip button or Enter/Space.
   Touch taps (including phones/tablets) retain their original flip behavior. */
(() => {
  const cardOf = target => target?.closest?.('#flashcard, #card');
  let lastPointer = null;

  document.addEventListener('pointerdown', e => {
    lastPointer = {card: cardOf(e.target), type: e.pointerType};
  }, true);

  document.addEventListener('click', e => {
    const card = cardOf(e.target);
    if (!card || e.target.closest('a')) return;

    // PointerEvent.click is available in modern browsers. The captured
    // pointerdown is a fallback for browsers reporting a plain MouseEvent.
    const type = e.pointerType || (lastPointer?.card === card ? lastPointer.type : '');
    const desktopMouse = type === 'mouse' ||
      (!type && e.detail > 0 && !!window.matchMedia?.('(hover: hover) and (pointer: fine)')?.matches);

    const selection = window.getSelection?.();
    const selectedCardText = !!(selection && !selection.isCollapsed && selection.toString().trim() &&
      ((selection.anchorNode && card.contains(selection.anchorNode)) ||
       (selection.focusNode && card.contains(selection.focusNode))));

    lastPointer = null;
    if (desktopMouse || selectedCardText) {
      // Block the card's existing click-to-flip handler, not text selection,
      // right-click menus, keyboard shortcuts, or dedicated controls.
      e.stopImmediatePropagation();
      if (desktopMouse) e.preventDefault();
    }
  }, true);
})();
