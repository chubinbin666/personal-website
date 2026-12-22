function displayNote(note){
  edit(note);rememberOpen(note);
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
  if(!mobileLayout.matches || event.target.closest('button,input,a,h1,h2,h3,img,audio,video,.studio-output') || !window.getSelection().isCollapsed)return;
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
  initOutline();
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
    article.style.setProperty('--visible', (viewport?.height||innerHeight)+'px');
    placeSlash();
  }
  let timer;
  function follow(){
    clearTimeout(timer);
    timer=setTimeout(keepCaretInView,75);
  }
  let lastHeight=viewport?.height;
  viewport?.addEventListener('resize',()=>{
    reposition();
    if(lastHeight-viewport.height>100)follow();
    lastHeight=viewport.height;
  });
  article.addEventListener('focusin',follow);
  article.addEventListener('input',follow);
  article.addEventListener('keyup',follow);
  article.addEventListener('touchstart',()=>clearTimeout(timer),{passive:true});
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

// Embedded browsers can silently suppress window.prompt and window.confirm.
function ask(label,initial){
  const previous=document.activeElement;
  previous?.blur();
  return new Promise(resolve=>{
    const dialog=node('dialog'),form=node('form'),title=node('h3',label),actions=node('div');
    dialog.id='decision';
    title.id='decision-label';
    dialog.setAttribute('aria-labelledby',title.id);
    form.append(title);
    const input=node('input');
    if(initial!==undefined){
      input.placeholder=label==='笔记标题'?label:'文件夹名称';input.maxLength=label==='笔记标题'?160:80;input.value=initial;
      input.required=true;input.autofocus=true;
      input.oninput=()=>input.setCustomValidity('');
      form.append(input);
    }
    const cancel=button('取消',()=>dialog.close()),ok=node('button',initial===undefined?'确认':'保存');
    cancel.type='button';ok.type='submit';ok.className='primary';
    actions.className='row';actions.append(cancel,ok);form.append(actions);
    form.onsubmit=e=>{
      e.preventDefault();
      if(initial!==undefined && !input.value.trim()){
        input.setCustomValidity('名称不能为空');input.reportValidity();return;
      }
      dialog.close('yes');
    };
    dialog.onclose=()=>{
      dialog.remove();
      resolve(dialog.returnValue==='yes'?(initial===undefined?true:input.value.trim()):null);
    };
    dialog.append(form);document.body.append(dialog);dialog.showModal();
    if(initial!==undefined){input.focus();input.select();}
  });
}
let armedEntry,armTimeout;
function acceptEntry(e,b){
  if(!mobileLayout.matches || !e.detail)return true;
  const open=armedEntry===b;
  clearTimeout(armTimeout);
  armedEntry?.classList.remove('armed');armedEntry=null;
  if(open)return true;
  armedEntry=b;b.classList.add('armed');
  armTimeout=setTimeout(()=>{b.classList.remove('armed');armedEntry=null;},650);
  return false;
}
function placeSlash(){
  const menu=$('slash');
  if(menu.hidden||!mobileLayout.matches)return;
  const v=window.visualViewport;
  const h=v?.height||innerHeight;
  const available=Math.min(310,Math.max(120,h-156));
  menu.style.maxHeight=available+'px';
  menu.style.top=(v?.offsetTop||0)+Math.max(8,(h-available)/2-20)+'px';
  menu.style.left=Math.max(8,(innerWidth-270)/2)+'px';
}
function triggerSlash(field){
  field.capture?.();
  slashKey({key:'/',currentTarget:field,preventDefault(){}});
}
function mobileSlash(e){
  if(!mobileLayout.matches||!e.target.matches('#body,.prose')||!e.cancelable||e.isComposing)return;
  if(e.inputType==='insertText' && ['/', '／'].includes(e.data)){
    e.preventDefault();triggerSlash(e.target);
  }
}
function lateSlash(e){
  if(!mobileLayout.matches||!e.target.matches('#body,.prose')||!['/','／'].includes(e.data))return;
  const field=e.target;
  // Some keyboards send only a committed input event.
  const s=getSelection();
  if(field.isContentEditable){
    const n=s.focusNode,i=s.focusOffset;
    if(n?.nodeType!==3||!i||n.data[i-1]!==e.data)return;
    n.deleteData(i-1,1);s.collapse(n,i-1);
  }else{
    const i=field.selectionStart;
    if(!i||field.value[i-1]!==e.data)return;
    field.setRangeText('',i-1,i,'end');
  }
  queueMicrotask(()=>{if(field.isConnected)triggerSlash(field);});
}
function keepCaretInView(){
  const field=document.activeElement,v=window.visualViewport;
  if(!mobileLayout.matches || !$('slash').hidden || !field.closest('#desk article') || !field.matches('.prose,textarea,input'))return;
  let rect=field.getBoundingClientRect();
  if(field.isContentEditable){
    const s=getSelection();
    const caret=s.rangeCount && s.getRangeAt(0).getClientRects()[0];
    const row=caretRow(field);
    if(!row||!s.isCollapsed)return;
    rect=caret?.height?caret:row.getBoundingClientRect();
  }else if(field.tagName==='TEXTAREA'){
    const mirror=node('div',field.value.slice(0,field.selectionEnd)),marker=node('span','|');
    const css=getComputedStyle(field);
    Object.assign(mirror.style,{position:'fixed',visibility:'hidden',width:field.clientWidth+'px',font:css.font,lineHeight:css.lineHeight,padding:css.padding,whiteSpace:field.wrap==='off'?'pre':'pre-wrap',overflowWrap:'break-word',top:rect.top-field.scrollTop+'px'});
    mirror.append(marker);document.body.append(mirror);
    rect=marker.getBoundingClientRect();mirror.remove();
  }
  const top=(v?.offsetTop||0)+105,bottom=(v?.offsetTop||0)+(v?.height||innerHeight)-135;
  const scroll=field.closest('.wide')||window;
  if(rect.bottom>bottom)scroll.scrollBy(0,rect.bottom-bottom+15);
  else if(rect.top<top)scroll.scrollBy(0,rect.top-top-6);
}

function caretRow(field){
  const n=getSelection().focusNode;
  const row=(n?.nodeType===1?n:n?.parentElement)?.closest('[data-prefix]');
  return field.contains(row)?row:null;
}
function initOutline(){
  const menu=$('outline'),list=$('outline-list');
  function add(label,level,go){
    const link=button(label||'未命名标题',()=>{
      menu.open=false;
      go();
    });
    link.dataset.level=level;list.append(link);
  }
  menu.ontoggle=()=>{
    if(!menu.open)return;
    list.replaceChildren();
    const preview=!$('preview').hidden;
    if(!preview&&$('blocks').hidden){
      const body=$('body');
      let offset=0,code=false;
      for(const line of body.value.split('\n')){
        if(/^```/.test(line))code=!code;
        const m=!code&&line.match(/^(#{1,3}) +(.+)/);
        const start=offset;
        if(m)add(m[2],m[1].length,()=>{
          body.focus({preventScroll:true});body.setSelectionRange(start,start);
          body.scrollIntoView({block:'center'});
          body.scrollTop=body.value.slice(0,start).split('\n').length*parseFloat(getComputedStyle(body).lineHeight)-60;
        });
        offset+=line.length+1;
      }
    }else for(const h of document.querySelectorAll(preview?'#preview :is(h1,h2,h3)':'#blocks .prose > [data-kind^=h]')){
      add(h.textContent,preview?h.tagName[1]:h.dataset.kind[1],()=>{
        if(preview){
          if(h.hidden)for(const parent of document.querySelectorAll('#preview [aria-expanded=false]'))parent.click();
          h.tabIndex=-1;h.focus({preventScroll:true});
        }else{
          if(h.hidden)expandEditor();
          const field=h.closest('.prose');
          field.focus({preventScroll:true});getSelection().collapse(h,0);field.capture();
        }
        h.scrollIntoView({block:'start'});
      });
    }
    if(!list.childElementCount)list.append(node('p','暂无标题。用 / 插入一至三级标题。'));
    list.scrollTop=0;
  };
  document.addEventListener('pointerdown',e=>{if(!menu.contains(e.target))menu.open=false;});
  document.addEventListener('keydown',e=>{if(e.key==='Escape')menu.open=false;});
}
