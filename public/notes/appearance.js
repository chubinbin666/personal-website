(() => {
  const menu = document.querySelector('#appearance');
  const picker = menu.querySelector('#tint');
  const swatches = [...menu.querySelectorAll('button')];
  const key = 'cbb.notes.background';
  function paint(color) {
    if (!/^#[0-9a-f]{6}$/i.test(color)) return;
    picker.value = color;
    const style = document.body.style;
    // Keep dark text readable even for black or saturated custom colors.
    style.backgroundColor = 'color-mix(in srgb, ' + color + ' 35%, white)';
    style.setProperty('--paper', 'color-mix(in srgb, ' + color + ' 10%, white)');
    if (color === picker.defaultValue) {
      style.removeProperty('background-color');
      style.removeProperty('--paper');
    } else if (swatches.some(button => button.style.getPropertyValue('--swatch') === color)) {
      style.backgroundColor = color;
    }
  }
  function save(color) {
    paint(color);
    try { localStorage.setItem(key, color); }
    catch { document.querySelector('#theme-info').textContent = '当前页面有效，无法记住颜色'; }
  }
  try { paint(localStorage.getItem(key)); } catch { /* Storage disabled */ }
  picker.oninput = () => paint(picker.value);
  picker.onchange = () => save(picker.value);
  for (const button of swatches) {
    button.onclick = () => save(button.style.getPropertyValue('--swatch'));
  }
  document.addEventListener('click', event => {
    if (!menu.contains(event.target)) menu.open = false;
  });
  menu.onkeydown = event => {
    if (event.key === 'Escape') menu.open = false;
  };
})();
