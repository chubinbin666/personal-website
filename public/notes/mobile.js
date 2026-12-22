function displayNote(note){
  edit(note);
  setView('detail');
  if(mobileLayout.matches){
    $('mode').click();
    window.scrollTo(0,0);
  }
}
function closeExtras(){
  $('extras').setAttribute('aria-expanded','false');
  $('actions').classList.remove('expanded');
}
function editFromPreview(event){
  if(!mobileLayout.matches || event.target.closest('button,input,a,h1,h2,h3,img') || !window.getSelection().isCollapsed)return;
  const line=Number(event.target.closest('[data-line]')?.dataset.line || 0);
  const offset=$('body').value.split('\n').slice(0,line).reduce((n,s)=>n+s.length+1,0);
  const cell=event.target.closest('td,th');
  const col=cell?.cellIndex, row=cell?.parentElement.rowIndex;
  $('mode').click();
  let field=$('body'),start=0;
  if(!$('blocks').hidden){
    const part=[...$('blocks').querySelectorAll('[data-start]')].reverse().find(p=>Number(p.dataset.start)<=offset);
    start=Number(part?.dataset.start||0);
    field=part?.matches('.prose')?part:part?.querySelector('table')?.rows[row]?.cells[col]?.firstChild || part?.querySelector('textarea,input') || $('blocks').querySelector('textarea');
  }
  field.focus({preventScroll:true});
  if(field.matches('.prose'))field.restore(offset-start);
  else if(field.matches('#body'))field.setSelectionRange(offset-start,offset-start);
  field.scrollIntoView({block:'nearest'});
}
function initMobile(){
  const article=document.querySelector('#desk article');
  $('extras').onclick=()=>{
    const open=$('actions').classList.toggle('expanded');
    $('extras').setAttribute('aria-expanded',String(open));
    $('actions').style.top=$('note-head').getBoundingClientRect().bottom+3+'px';
  };
  document.addEventListener('click',e=>{
    if(!e.target.closest('#extras,#template'))closeExtras();
  });
  $('template').addEventListener('change',closeExtras);
  document.addEventListener('keydown',e=>{if(e.key==='Escape')closeExtras();});
  $('title').addEventListener('focus',()=>{if(mobileLayout.matches && !$('preview').hidden)$('mode').click();});
  $('preview').addEventListener('click',editFromPreview);
  const viewport=window.visualViewport;
  function reposition(){
    const bottom=viewport && viewport.scale===1?Math.max(0,innerHeight-viewport.height-viewport.offsetTop):0;
    article.style.setProperty('--keyboard',bottom+'px');
  }
  viewport?.addEventListener('resize',reposition);
  viewport?.addEventListener('scroll',reposition);
  mobileLayout.addEventListener('change',closeExtras);
  reposition();
  // Keep the keyboard up when tapping an inline formatting tool.
  $('format').addEventListener('pointerdown',e=>{
    if(mobileLayout.matches && e.target.closest('[data-format]') && document.activeElement.matches('#body,.prose'))e.preventDefault();
  });
  let origin;
  article.addEventListener('touchstart',e=>{
    origin=null;
    if(!mobileLayout.matches || e.touches.length!==1 || e.target.closest('input,textarea,select,button,table,pre,#format,#actions,#slash,.sheet') || !window.getSelection().isCollapsed)return;
    origin=e.touches[0];
  },{passive:true});
  article.addEventListener('touchcancel',()=>{origin=null;});
  article.addEventListener('touchend',e=>{
    if(!origin)return;
    const dx=origin.clientX-e.changedTouches[0].clientX,dy=Math.abs(origin.clientY-e.changedTouches[0].clientY);
    origin=null;
    if(dx>85 && dx>dy*2 && window.getSelection().isCollapsed){
      if(e.cancelable)e.preventDefault();
      closeExtras();$('back').click();
    }
  },{passive:false});
}
