/* Desktop text selection for public flashcards. Touch taps and keyboard shortcuts remain unchanged. */
(() => {
  let down = null;
  let dragged = null;
  const targetCard = node => node?.closest?.('#flashcard, #card');
  document.addEventListener('pointerdown', e => {
    down = null;
    dragged = null;
    const card = targetCard(e.target);
    if (card && e.pointerType === 'mouse' && e.button === 0) {
      down = { card, id: e.pointerId, x: e.clientX, y: e.clientY, moved: false };
    }
  }, true);
  document.addEventListener('pointermove', e => {
    if (down && e.pointerId === down.id && Math.hypot(e.clientX-down.x,e.clientY-down.y) > 5) down.moved = true;
  }, true);
  document.addEventListener('pointerup', e => {
    if (down && e.pointerId === down.id) {
      if (Math.hypot(e.clientX-down.x,e.clientY-down.y) > 5 || down.moved) dragged = down.card;
      down = null;
    }
  }, true);
  document.addEventListener('pointercancel', () => { down = null; dragged = null }, true);
  document.addEventListener('click', e => {
    const card = targetCard(e.target);
    if (!card || e.target.closest('a')) return;
    const selection = window.getSelection?.();
    const isSelectingCardText = !!(selection && !selection.isCollapsed && selection.toString().trim() &&
      ((selection.anchorNode && card.contains(selection.anchorNode)) ||
       (selection.focusNode && card.contains(selection.focusNode))));
    if (dragged === card || isSelectingCardText) {
      e.preventDefault();
      e.stopImmediatePropagation();
      dragged = null;
    }
  }, true);
})();
