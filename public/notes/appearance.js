const notesAppearance = (() => {
  const el = id => document.getElementById(id);
  const menu = el('appearance'), body = document.body, wall = el('wall');
  const info = el('theme-info'), initial = info.textContent;
  const defaults = {tint:'#f7f9f8',night:false,face:'system-ui',size:16,spacing:0,leading:1.8,fade:55,blur:2};
  const units = {size:'px',spacing:'px',leading:'倍',fade:'%',blur:'px'};
  const swatches = [...menu.querySelectorAll('.row button')];
  let prefix='', folder='', theme, version=0;
  function read(key) {
    try { return localStorage.getItem(prefix+key); } catch { return null; }
  }
  function store(key,value) {
    try {
      if (value===null) localStorage.removeItem(prefix+key);
      else localStorage.setItem(prefix+key,value);
      info.textContent=initial;
    } catch { info.textContent='本机存储不可用或已满，本次调整无法保存'; }
  }
  function paint() {
    const style=body.style, color=theme.tint;
    const preset=swatches.some(b=>b.style.getPropertyValue('--swatch')===color);
    body.classList.toggle('night',theme.night);
    style.backgroundColor=theme.night ? 'color-mix(in srgb, '+color+' 6%, #07111d)' :
      color===defaults.tint ? '' : preset ? color : 'color-mix(in srgb, '+color+' 35%, white)';
    style.setProperty('--paper',theme.night?'#192535': 'color-mix(in srgb, '+color+' 10%, white)');
    style.setProperty('--face',theme.face==='serif'?'"Songti SC", SimSun, serif':theme.face);
    style.setProperty('--size',theme.size+'px');
    style.setProperty('--leading',theme.leading);
    style.setProperty('--spacing',theme.spacing+'px');
    wall.style.opacity=(100-theme.fade)/100;
    wall.style.filter='blur('+theme.blur+'px)';
    for (const [id,unit] of Object.entries(units)) el(id).nextElementSibling.value=theme[id]+unit;
  }
  function sync() {
    for (const id in defaults) {
      const field=el(id);
      field[id==='night'?'checked':'value']=theme[id];
    }
    paint();
  }
  function save() {
    store(el('own').checked?folder:'global', JSON.stringify(theme));
  }
  function load() {
    const override=folder && read(folder);
    el('own').checked=!!override;
    theme={...defaults};
    try {
      const saved=JSON.parse(override || read('global'));
      if (saved) Object.assign(theme,saved);
      else theme.tint=localStorage.getItem('cbb.notes.background') || defaults.tint;
    } catch {}
    sync();
  }
  for (const id in defaults) {
    const field=el(id);
    field.oninput=field.onchange=event=>{
      theme[id]=id==='night'?field.checked:field.type==='range'?field.valueAsNumber:field.value;
      paint();
      if(event.type==='change') save();
    };
  }
  for(const button of swatches) button.onclick=()=>{
    theme.tint=button.style.getPropertyValue('--swatch');
    sync(); save();
  };
  el('own').onchange=()=>{
    if(el('own').checked) save();
    else {store(folder,null);load();}
  };
  el('reset-style').onclick=()=>{theme={...defaults};sync();save();};
  function clearPhoto() {
    version++;
    wall.width=1;
    body.classList.remove('photo');
    el('photo').value='';
  }
  async function display(blob,persist) {
    const ticket=++version;
    try {
      const bitmap=await createImageBitmap(blob);
      try {
        if(ticket!==version) return;
        const scale=Math.min(1,1440/Math.max(bitmap.width,bitmap.height));
        wall.width=Math.max(1,Math.round(bitmap.width*scale));
        wall.height=Math.max(1,Math.round(bitmap.height*scale));
        wall.getContext('2d').drawImage(bitmap,0,0,wall.width,wall.height);
        body.classList.add('photo');
        if(persist) store('photo',wall.toDataURL('image/jpeg',0.75));
      } finally {bitmap.close();}
    } catch {if(ticket===version) info.textContent='图片无法读取，请换一张';}
  }
  el('photo').onchange=()=>{
    const file=el('photo').files[0];
    if(!file) return;
    if(!['image/jpeg','image/png','image/webp'].includes(file.type) || file.size>15*1024*1024) {
      info.textContent='请选择 15 MB 以内的 JPG、PNG 或 WebP';
      return;
    }
    display(file,true);
  };
  el('erase').onclick=()=>{clearPhoto();store('photo',null);};
  el('finish-style').onclick=()=>{menu.open=false;menu.querySelector('summary').focus();};
  document.addEventListener('click',e=>{if(!menu.contains(e.target)) menu.open=false;});
  menu.onkeydown=e=>{if(e.key==='Escape') menu.open=false;};
  return (user,selected)=>{
    const next=user?'cbb.notes.style.'+user+'.':'';
    if(next!==prefix) {
      clearPhoto();
      prefix=next;
      menu.hidden=!user;
      menu.open=false;
      info.textContent=initial;
      const photo=user && read('photo');
      if(photo) {
        try {
          const bytes=Uint8Array.from(atob(photo.split(',')[1]),c=>c.charCodeAt(0));
          display(new Blob([bytes],{type:'image/jpeg'}),false);
        } catch {info.textContent='本机图片无法读取';}
      }
    }
    folder=selected?'folder.'+selected.id:'';
    el('scope').hidden=!folder;
    el('scope-name').textContent=selected?.name || '';
    if(user) load();
    else {theme={...defaults};sync();}
  };
})();
