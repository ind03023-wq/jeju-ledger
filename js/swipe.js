// Swipe right anywhere to go back. The screen follows the finger until it is released.
(function (root) {
  const LOCK_PX = 12;   // movement before deciding between a swipe and a scroll
  const BACK_PX = 80;   // distance that counts as "back"

  function attach(area, { target, canGoBack, onBack }) {
    let start = null; // { x, y, el, swiping }
    const reset = () => {
      if (start && start.el) { start.el.style.transition = ''; start.el.style.transform = ''; }
      start = null;
    };
    area.addEventListener('touchstart', (e) => {
      reset();
      const typing = e.target.closest('input, textarea, select'); // dragging there moves the text cursor
      if (e.touches.length !== 1 || typing || !canGoBack()) return;
      start = { x: e.touches[0].clientX, y: e.touches[0].clientY, el: null, swiping: false };
    }, { passive: true });

    area.addEventListener('touchmove', (e) => {
      if (!start) return;
      if (e.touches.length !== 1) { reset(); return; }
      const dx = e.touches[0].clientX - start.x, dy = e.touches[0].clientY - start.y;
      if (!start.swiping) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) < LOCK_PX) return;
        if (dx < Math.abs(dy) * 1.5) { start = null; return; } // vertical scroll or a left swipe
        start = { ...start, swiping: true, el: target() };
        start.el.style.transition = 'none';
      }
      if (e.cancelable) e.preventDefault();
      start.el.style.transform = `translateX(${Math.max(0, dx)}px)`;
    }, { passive: false });

    area.addEventListener('touchend', (e) => {
      if (!start || !start.swiping) { start = null; return; }
      if (e.cancelable) e.preventDefault(); // no click on the button under the finger
      const far = e.changedTouches[0].clientX - start.x >= BACK_PX;
      reset();
      if (far) onBack();
    }, { passive: false });
    area.addEventListener('touchcancel', reset);
  }

  root.SwipeBack = { attach };
})(self);
