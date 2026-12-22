function initGuide() {
  const storageKey = 'yonghe-v2';
  const visits = [...document.querySelectorAll('[data-visit]')];
  const storageNote = document.getElementById('storage-note');

  function renderProgress() {
    const done = new Set(visits.filter(box => box.checked).map(box => box.dataset.visit));
    for (const link of document.querySelectorAll('[data-map]')) {
      link.classList.toggle('done', done.has(link.dataset.map));
    }
    document.getElementById('progress').textContent = `已参观 ${done.size} / ${visits.length} 个条目`;
    document.getElementById('bar').style.width = 100 * done.size / visits.length + '%';
  }

  function saveProgress() {
    renderProgress();
    const data = Object.fromEntries(visits.map(box => [box.dataset.visit, box.checked]));
    try {
      if (visits.some(box => box.checked)) localStorage.setItem(storageKey, JSON.stringify(data));
      else localStorage.removeItem(storageKey);
      storageNote.textContent = '';
    } catch {
      storageNote.textContent = '更改未能保存，仅本页有效。';
    }
  }

  try {
    const data = JSON.parse(localStorage.getItem(storageKey) || '{}');
    for (const box of visits) box.checked = data[box.dataset.visit] === true;
  } catch {
    storageNote.textContent = '无法读取本机记录，请检查浏览器存储权限。';
  }
  renderProgress();
  for (const box of visits) box.addEventListener('change', saveProgress);
  document.getElementById('reset').onclick = () => {
    if (!confirm('清空本浏览器的全部雍和宫参观记录？')) return;
    for (const box of visits) box.checked = false;
    saveProgress();
  };

  async function copyText(text, button) {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const field = document.getElementById('copy-text');
      field.value = text;
      const dialog = document.getElementById('manual');
      if (!dialog.showModal) return window.prompt('请手动复制以下话术', text);
      dialog.showModal();
      field.focus();
      field.select();
      return;
    }
    button.textContent = '已复制';
    setTimeout(() => { button.textContent = button.dataset.label; }, 1400);
  }
  for (const button of document.querySelectorAll('[data-copy], #copy-template')) {
    button.dataset.label = button.textContent;
    button.onclick = () => {
      const source = button.dataset.copy ? button.closest('.hall').querySelector('.words')
        : document.getElementById('template-text');
      copyText(source.textContent.trim(), button);
    };
  }
}
