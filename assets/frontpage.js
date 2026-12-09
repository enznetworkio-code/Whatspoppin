const deck = document.querySelector('.photo-deck');
if (deck) {
  const controls = deck.querySelector('.photo-controls');
  const buttons = Array.from(controls.querySelectorAll('[data-photo-target]'));
  const frames = Array.from(deck.querySelectorAll('[data-photo-frame]'));
  const announcement = deck.querySelector('[data-photo-status]');
  let selection = 0;

  for (const [index, button] of buttons.entries()) {
    button.addEventListener('click', async () => {
      const frame = frames.find(item => item.id === button.dataset.photoTarget);
      const img = frame?.querySelector('img');
      const request = ++selection;
      if (!frame || !img || !frame.hidden) return;
      img.loading = 'eager';
      try {
        await img.decode();
      } catch {
        if (request === selection) announcement.textContent = 'Couldn’t load that photo. Try again.';
        return;
      }
      if (request !== selection) return;
      for (const item of frames) {
        item.hidden = item !== frame;
        item.classList.toggle('is-entering', item === frame);
      }
      for (const item of buttons) item.setAttribute('aria-pressed', String(item === button));
      announcement.textContent = `Photo ${index + 1} of ${buttons.length}. ${img.alt}.`;
    });
  }
  controls.hidden = false;
}
