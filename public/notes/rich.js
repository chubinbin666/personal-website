// A prose region sits between Markdown tables and fenced code blocks.
// Render only known constructs. User text never becomes HTML.
const prefixRE=/^(> |💡 |⚠️ |::center |::right |#{1,3} +|[-*] +\[[ xX]\] +|[-*] +|\d+\. +)/;
function decorateLine(row,prefix){
  row.dataset.prefix=prefix;
  const kind={'> ':'quote','💡 ':'tip','⚠️ ':'warning','::center ':'center','::right ':'right'}[prefix];
  if(kind){row.dataset.kind=kind;row.dataset.marker='';return;}
  const task=/\[[ xX]\]/.test(prefix);
  row.dataset.kind=task?'task':prefix.startsWith('#')?'h'+prefix.trim().length:
    /^\d/.test(prefix)?'ordered':prefix?'bullet':'text';
  row.dataset.marker=prefix.startsWith('#')?'':task?(/\[[xX]\]/.test(prefix)?'☑':'☐'):row.dataset.kind==='bullet'?'•':prefix.trim();
}
function paintProse(field,text){
  const fragment=document.createDocumentFragment();
  for(const line of text.split('\n')){
    const row=node('div'),prefix=line.match(prefixRE)?.[0]||'';
    decorateLine(row,prefix);
    line.slice(prefix.length).split(/(\*\*[^*]+\*\*)/g).forEach((s,i)=>{
      if(s)row.append(i%2?node('b',s.slice(2,-2)):s);
    });
    decorateTree(row);
    if(line==='---')row.dataset.kind='divider';
    if(!row.firstChild)row.append(node('br'));
    fragment.append(row);
  }
  field.replaceChildren(fragment);
}
function proseModel(field){
  let text='';
  const points=[],bounds=new Map();
  function walk(el){
    if(el.nodeType===3){
      const from=text.length;
      text+=el.data;
      points.push({el,from,to:text.length});
      bounds.set(el,from);
      return;
    }
    const bold=el.matches('b,strong') && el.textContent;
    const mark=el.dataset.style;
    if(mark)text+='<'+mark+'>';
    if(bold)text+='**';
    text+=el.dataset.prefix||'';
    const starts=[text.length];
    bounds.set(el,starts);
    if(el.parentNode===field && !el.textContent)points.push({el,from:text.length,to:text.length});
    el.childNodes.forEach((child,i)=>{
      if(i && (child.nodeName==='DIV'||child.nodeName==='P'))text+='\n';
      if(child.nodeName==='BR' && child.nextSibling)text+='\n';
      walk(child);starts.push(text.length);
    });
    if(bold)text+='**';
    if(mark)text+='</'+mark+'>';
    if(el.parentNode===field && el.lastChild?.nodeName==='B'){
      points.push({el,from:text.length,to:text.length,end:true});
    }
  }
  walk(field);
  function pos(el,i){
    const value=bounds.get(el);
    return typeof value==='number'?value+i:value?.[i]??text.length;
  }
  function point(n){
    const p=points.find(x=>x.to>=n)||points.at(-1);
    if(p?.end)return [p.el,p.el.childNodes.length];
    return p?[p.el,Math.min(p.to-p.from,Math.max(0,n-p.from))]:[field,0];
  }
  return {text,pos,point};
}
function setupProse(field,raw,base,commit){
  field.base=base;field.className='prose';
  field.contentEditable='true';
  field.setAttribute('role','textbox');
  field.setAttribute('aria-label','笔记正文');
  field.setAttribute('aria-multiline','true');
  paintProse(field,raw);
  field.rawLength=()=>raw.length;
  field.restore=(a,b=a)=>{
    field.focus({preventScroll:true});
    const m=proseModel(field);
    getSelection().setBaseAndExtent(...m.point(a),...m.point(b));
    field.capture();
  };
  field.capture=()=>{
    const s=getSelection();
    if(!s.rangeCount || !field.contains(s.anchorNode)||!field.contains(s.focusNode))return;
    const m=proseModel(field),r=s.getRangeAt(0);
    $('body').setSelectionRange(base()+m.pos(r.startContainer,r.startOffset),base()+m.pos(r.endContainer,r.endOffset));
  };
  function sync(){
    raw=proseModel(field).text;commit(raw);field.capture();
  }
  field.syncFormat=sync;
  field.oninput=event=>{
    sync();
    if(event.isComposing||composing)return;
    const s=getSelection(),row=s.anchorNode?.parentElement?.closest('[data-prefix]');
    if(!row||!s.isCollapsed)return;
    const prefix=row.textContent.match(prefixRE)?.[0];
    const autoPrefix=!row.dataset.prefix && prefix && row.textContent===prefix;
    const autoBold=event.data==='*' && /\*\*[^*]+\*\*/.test(row.textContent);
    if(autoPrefix||autoBold){
      const cursor=$('body').selectionStart-base(),text=proseModel(field).text;
      paintProse(field,text);field.restore(cursor);sync();
    }
  };
  field.onmousedown=e=>{
    if(e.target===field && e.clientY>=field.lastElementChild?.getBoundingClientRect().bottom){
      e.preventDefault();field.restore(proseModel(field).text.length);
    }
  };
  field.onkeyup=field.onmouseup=field.onfocus=field.capture;
  field.onclick=e=>{
    const heading=e.target.closest('[data-kind^=h]');
    if(heading&&e.clientX-heading.getBoundingClientRect().left<25){
      heading.dataset.folded=String(heading.dataset.folded!=='true');
      foldEditor();return;
    }
    const row=e.target.closest('[data-kind=task]');
    if(!row||e.clientX-row.getBoundingClientRect().left>27)return;
    const prefix=row.dataset.prefix;
    decorateLine(row,prefix.replace(/\[[ xX]\]/,prefix.includes('[ ]')?'[x]':'[ ]'));
    sync();
  };
  field.onpaste=e=>{
    e.preventDefault();
    if(e.clipboardData.files.length)return upload(e.clipboardData.files[0]);
    field.capture();insert(richPaste(e.clipboardData).replace(/\r\n?/g,'\n'));
  };
  field.ondrop=e=>e.preventDefault();
  field.onkeydown=e=>{
    if(e.isComposing)return;
    field.capture();
    if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='b'){
      e.preventDefault();$('format').querySelector('[data-format=bold]').click();return;
    }
    slashKey(e);
  };
  field.onbeforeinput=e=>{
    if(e.isComposing||!e.cancelable)return;
    const input=e.inputType;
    if(input==='formatBold'){e.preventDefault();$('format').querySelector('[data-format=bold]').click();return;}
    if(!['insertParagraph','insertLineBreak','deleteContentBackward'].includes(input))return;
    field.capture();
    const body=$('body'),a=body.selectionStart-base(),b=body.selectionEnd-base();
    const text=proseModel(field).text,line=text.lastIndexOf('\n',a-1)+1;
    const prefix=text.slice(line).match(prefixRE)?.[0]||'';
    const empty=(a===text.length||text[a]==='\n')&&a===line+prefix.length;
    const back=input==='deleteContentBackward';
    if(back && (a!==b||a!==line+prefix.length||(!prefix&&!line)))return;
    e.preventDefault();
    let from=a,add='\n';
    if(back || (prefix && empty && a===b)){
      from=prefix?line:line-1;add='';
    }else if(input==='insertParagraph' && prefix && !prefix.startsWith('#')&&!['> ','💡 ','⚠️ '].includes(prefix)){
      add+=prefix.replace(/\[x\]/i,'[ ]').replace(/^\d+/,n=>String(Number(n)+1));
    }
    const next=text.slice(0,from)+add+text.slice(b);
    paintProse(field,next);raw=next;commit(next);field.restore(from+add.length);
    requestAnimationFrame(()=>{
      if(document.activeElement!==field)return;
      if(mobileLayout.matches)keepCaretInView();
      else caretRow(field)?.scrollIntoView({block:'nearest'});
    });
  };
}
function richFormat(key){
  const body=$('body'),a=body.selectionStart,b=body.selectionEnd,text=body.value;
  const format=markdownFormats[key];
  if(!format||$('blocks').hidden)return false;
  const field=document.querySelector('.prose');
  if(!field)return false;
  let next,from,to;
  if(key==='bold'||key==='wiki'){
    const [left,right,placeholder]=format;
    const selected=text.slice(a,b)||placeholder;
    if(selected.includes('\n')){message('请在同一段落内选择文字。');return true;}
    const unwrap=a>=left.length&&text.slice(a-left.length,a)===left&&text.slice(b,b+right.length)===right;
    next=unwrap?text.slice(0,a-left.length)+selected+text.slice(b+right.length):text.slice(0,a)+left+selected+right+text.slice(b);
    from=a+(unwrap?-left.length:left.length);to=from+selected.length;
  }else{
    const start=a?text.lastIndexOf('\n',a-1)+1:0;
    let end=text.indexOf('\n',Math.max(a,b-1));if(end<0)end=text.length;
    const rows=text.slice(start,end).split('\n');
    const prefix=format[0],clear=rows.every(r=>r.match(prefixRE)?.[0]===prefix);
    const replacement=rows.map((r,i)=>(clear?'':key==='ordered'?(i+1)+'. ':prefix)+r.replace(prefixRE,'')).join('\n');
    next=text.slice(0,start)+replacement+text.slice(end);
    from=to=start+replacement.length;
  }
  if(next.length>body.maxLength){message('正文长度超限。');return true;}
  body.value=next;changed();buildEditor(from,to);
  return true;
}

function expandEditor(){
  for(const h of $('blocks').querySelectorAll('[data-folded]'))delete h.dataset.folded;
  foldEditor();
}
function foldEditor(){
  let level=0;
  for(const item of $('blocks').children){
    if(!item.matches('.prose')){item.hidden=!!level;continue;}
    for(const row of item.children){
      const depth=Number(row.dataset.kind?.match(/^h([1-3])$/)?.[1]);
      if(depth<=level)level=0;
      row.hidden=!!level;
      if(!level&&depth&&row.dataset.folded==='true')level=depth;
    }
  }
}
