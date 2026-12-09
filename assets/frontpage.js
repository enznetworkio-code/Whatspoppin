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

const featureSwitch = document.querySelector('[data-feature-switch]');
if (featureSwitch) {
  const bar = featureSwitch.querySelector('[role=tablist]');
  const tabs = Array.from(bar.querySelectorAll('[role=tab]'));
  const panels = Array.from(featureSwitch.querySelectorAll('[data-feature-panel]'));

  function showFeature(active, animate) {
    for (const tab of tabs) {
      const selected = tab === active;
      tab.setAttribute('aria-selected', String(selected));
      tab.tabIndex = selected ? 0 : -1;
    }
    for (const panel of panels) {
      const selected = panel.id === active.getAttribute('aria-controls');
      panel.hidden = !selected;
      panel.classList.toggle('is-entering', selected && animate);
    }
  }

  for (const [index, tab] of tabs.entries()) {
    const panel = panels.find(item => item.id === tab.getAttribute('aria-controls'));
    panel?.setAttribute('role', 'tabpanel');
    panel?.setAttribute('aria-labelledby', tab.id);
    tab.addEventListener('click', () => showFeature(tab, true));
    tab.addEventListener('keydown', event => {
      let next;
      switch (event.key) {
        case 'ArrowLeft': next = (index + tabs.length - 1) % tabs.length; break;
        case 'ArrowRight': next = (index + 1) % tabs.length; break;
        case 'Home': next = 0; break;
        case 'End': next = tabs.length - 1; break;
        default: return;
      }
      event.preventDefault();
      showFeature(tabs[next], true);
      tabs[next].focus();
    });
  }
  showFeature(tabs[0], false);
  bar.hidden = false;
}
