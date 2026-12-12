/* Public flashcards: mouse selects text; real touch taps still flip.
   iPad Safari can report synthetic click pointerType="mouse" after a touch.
   Record the preceding touch rather than trusting click.pointerType alone. */
(() => {
  const cardOf = target => target?.closest?.('#flashcard, #card');
  let lastPointer = null;
  let lastTouch = null;

  document.addEventListener('touchstart', e => {
    const card = cardOf(e.target);
    lastTouch = card ? { card, at: Date.now() } : null;
  }, { capture: true, passive: true });

  document.addEventListener('pointerdown', e => {
    lastPointer = { card: cardOf(e.target), type: e.pointerType };
  }, true);

  document.addEventListener('click', e => {
    const card = cardOf(e.target);
    if (!card || e.target.closest('a')) return;

    // Genuine screen taps take priority even if Safari generates a mouse click.
    const recentTouch = lastTouch?.card === card && Date.now() - lastTouch.at < 1200;
    const pointerTouch = lastPointer?.card === card &&
      (lastPointer.type === 'touch' || lastPointer.type === 'pen');
    const tap = recentTouch || pointerTouch ||
      e.pointerType === 'touch' || e.pointerType === 'pen';

    if (tap) {
      lastTouch = null;
      lastPointer = null;
      return; // Let the existing card click handler flip exactly once.
    }

    const type = e.pointerType || (lastPointer?.card === card ? lastPointer.type : '');
    const mouse = type === 'mouse' ||
      (!type && e.detail > 0 && !!window.matchMedia?.('(hover: hover) and (pointer: fine)')?.matches);

    lastPointer = null;
    if (mouse) {
      // Mouse: normal selection, right-click, and dedicated flip button work.
      // A bare click on the card does not flip it.
      e.stopImmediatePropagation();
    }
  }, true);
})();
