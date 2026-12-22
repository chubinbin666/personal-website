// Keep Markdown as the only persisted document. Unedited blocks retain their original source.
const fence='```';
const commands=[
 ['heading','H1','一级标题'],['h2','H2','二级标题'],['h3','H3','三级标题'],
 ['ordered','1.','有序列表'],['list','•','无序列表'],['code','{ }','代码块'],
 ['table','▦','表格'],['todo','☑','待办'],['bold','B','加粗'],['wiki','↗','双链'],['literal','/','输入斜杠']
];
function initBlocks(){
  new ResizeObserver(()=>{
    for(const field of document.querySelectorAll('#blocks .prose')){
      if(field.clientWidth){field.style.height='auto';field.style.height=field.scrollHeight+3+'px';}
    }
  }).observe($('blocks'));
  $('source').onclick=()=>{
    const raw=$('source').getAttribute('aria-pressed')!=='true';
    $('source').setAttribute('aria-pressed',String(raw));
    $('source').textContent=raw?'返回编辑':'源码';
    buildEditor();
  };
  $('toggle-dir').onclick=()=>{
    const hidden=$('desk').classList.toggle('compact');
    $('toggle-dir').setAttribute('aria-expanded',String(!hidden));
  };
  document.addEventListener('pointerdown',e=>{if(!$('slash').contains(e.target))hideSlash();});
  document.addEventListener('scroll',e=>{if(e.target!==$('slash'))hideSlash();},true);
  window.addEventListener('resize',hideSlash);
  $('body').onkeydown=slashKey;
  $('blocks').oncompositionstart=$('body').oncompositionstart;
  $('blocks').oncompositionend=$('body').oncompositionend;
}
function hideSlash(){
  $('slash').hidden=true;
  $('slash').replaceChildren();
}
function slashKey(e){
  if(e.key!=='/' || e.isComposing || e.metaKey || e.ctrlKey || e.altKey)return;
  const field=e.target, pos=field.selectionStart;
  if(pos && !/\s/.test(field.value[pos-1]))return;
  e.preventDefault();
  const menu=$('slash');
  const mirror=node('div',field.value.slice(0,pos)),marker=node('span','|');
  mirror.append(marker,field.value.slice(pos));
  const css=getComputedStyle(field),rect=field.getBoundingClientRect();
  Object.assign(mirror.style,{position:'fixed',visibility:'hidden',left:rect.left+'px',top:rect.top+'px',
    width:field.clientWidth+'px',font:css.font,padding:css.padding,lineHeight:css.lineHeight,whiteSpace:'pre-wrap',overflowWrap:'break-word'});
  document.body.append(mirror);
  const caret=marker.getBoundingClientRect();
  mirror.remove();
  const top=caret.top-field.scrollTop;
  const input=node('input'),items=node('div');
  input.placeholder='输入关键词';input.setAttribute('aria-label','筛选插入命令');
  menu.replaceChildren(input,items);
  menu.hidden=false;
  menu.style.left=Math.max(8,Math.min(innerWidth-258,caret.left))+'px';
  menu.style.top=Math.max(8,top+caret.height+320<innerHeight?top+caret.height:top-314)+'px';
  let index=0;
  function select(){
    [...items.children].forEach((b,i)=>b.classList.toggle('chosen',i===index));
    const b=items.children[index];
    if(b)menu.scrollTop=Math.max(0,b.offsetTop-145);
  }
  function populate(){
    items.replaceChildren();index=0;
    menu.scrollTop=0;
    for(const [key,icon,name] of commands){
      if(!(key+name+icon).toLowerCase().includes(input.value.toLowerCase()))continue;
      const b=button(name,()=>{
        hideSlash();field.focus();
        if(key==='literal')insert('/');
        else $('format').onclick({target:{dataset:{format:key}}});
      });
      const symbol=node('span',icon);symbol.setAttribute('aria-hidden','true');
      b.prepend(symbol);items.append(b);
    }
    select();
  }
  input.oninput=populate;
  input.onkeydown=event=>{
    if(event.isComposing)return;
    if(event.key==='Escape'){hideSlash();field.focus();}
    if(event.key==='Enter'){event.preventDefault();items.children[index]?.click();}
    if(['ArrowDown','ArrowUp'].includes(event.key)&&items.children.length){
      event.preventDefault();index=(index+(event.key==='ArrowDown'?1:-1)+items.children.length)%items.children.length;select();
    }
  };
  populate();input.focus({preventScroll:true});
}
function insertBlock(type){
  $('source').setAttribute('aria-pressed','false');$('source').textContent='源码';
  const body=$('body'), start=body.selectionStart,end=body.selectionEnd;
  const selected=body.value.slice(start,end);
  const before=start && body.value[start-1]!=='\n'?'\n':'';
  const after=body.value[end]==='\n'?'':'\n';
  const raw=type==='code'?fence+'\n'+selected+'\n'+fence:'| 项目 | 说明 |\n| --- | --- |\n|  |  |\n|  |  |';
  if(type==='table' && selected && !confirm('用空白表格替换选中文字？'))return;
  if(selected.includes(fence))return message('选区包含代码围栏，请另选插入位置。');
  if(body.value.length+raw.length+before.length+after.length-(end-start)>body.maxLength)return message('正文长度超限。');
  body.setRangeText(before+raw+after,start,end,'end');
  changed();buildEditor(undefined,undefined,start+before.length);
}
function splitDocument(text){
  const lines=text.split('\n'),parts=[];
  let plain=0;
  for(let i=0;i<lines.length;){
    const start=i,match=lines[i].match(/^```([\w+-]*) *$/);
    let part;
    if(match){
      let j=i+1;
      while(j<lines.length && !/^``` *$/.test(lines[j]))j++;
      if(j===lines.length)break;
      part={type:'code',lang:match[1],text:lines.slice(i+1,j).join('\n')};i=j+1;
    }else if(/^\|.*\|$/.test(lines[i]) && /^\|(?:\s*:?-{3,}:?\s*\|)+$/.test(lines[i+1]||'')){
      i+=2;
      while(i<lines.length && /^\|.*\|$/.test(lines[i]))i++;
      const rows=lines.slice(start,i).map(line=>line.slice(1,-1).split('|').map(x=>x.trim()));
      if(rows.some(r=>r.length!==rows[0].length)||rows.length*rows[0].length>1500)continue;
      const separator=rows.splice(1,1)[0];
      part={type:'table',rows,separator};
    }else{i++;continue;}
    if(start>plain)parts.push({type:'text',raw:lines.slice(plain,start).join('\n')});
    parts.push({...part,raw:lines.slice(start,i).join('\n')});plain=i;
  }
  if(plain<lines.length)parts.push({type:'text',raw:lines.slice(plain).join('\n')});
  return parts;
}
function buildEditor(start,end=start,activate){
  hideSlash();
  const box=$('blocks'),body=$('body'),parts=splitDocument(body.value);
  box.replaceChildren();
  box.hidden=body.hidden || $('source').getAttribute('aria-pressed')==='true' || !parts.some(p=>p.type!=='text');
  body.classList.toggle('source-only',!box.hidden);
  if(box.hidden)return;
  const offset=p=>parts.slice(0,parts.indexOf(p)).reduce((n,x)=>n+x.raw.length+1,0);
  function sync(){
    body.value=parts.map(p=>p.raw).join('\n');
    changed();
  }
  const initial=parts.find(p=>offset(p)===activate);
  function addSpace(index){
    const field=node('textarea');
    field.className='prose';field.rows=1;field.placeholder='继续输入，或按 /';
    let part=parts[index]?.type==='text'?parts[index]:null;
    field.value=part?.raw||'';
    if(part)field.dataset.start=offset(part);
    function size(){field.style.height='auto';field.style.height=field.scrollHeight+3+'px';}
    function select(){
      const base=part?offset(part):index===0?0:body.value.length;
      body.setSelectionRange(base+field.selectionStart,base+field.selectionEnd);
    }
    field.oninput=()=>{
      if(!part){part={type:'text'};parts.splice(index===0?0:parts.length,0,part);}
      part.raw=field.value;sync();select();size();
    };
    field.onfocus=field.onselect=field.onkeyup=field.onclick=select;
    field.onkeydown=slashKey;
    field.onpaste=body.onpaste;
    box.append(field);size();
    if(part && start>=offset(part) && start<=offset(part)+part.raw.length){
      field.focus();field.setSelectionRange(start-offset(part),end-offset(part));select();
    }
  }
  if(parts[0].type!=='text')addSpace(0);
  parts.forEach((part,i)=>{
    if(part.type==='text'){addSpace(i);return;}
    const block=node('section'),bar=node('div');
    block.dataset.start=offset(part);
    block.className='document-block';bar.className='block-bar';
    box.append(block);block.append(bar);
    const remove=button('移除',()=>{
      if(!confirm('移除此内容块？'))return;
      parts.splice(parts.indexOf(part),1);sync();buildEditor();
    });
    function position(){body.setSelectionRange(offset(part)+part.raw.length,offset(part)+part.raw.length);}
    block.onfocusin=position;
    if(part.type==='code'){
      const lang=node('select'),code=node('textarea'),gutter=node('pre'),grid=node('div');
      for(const key of new Set(['','js','ts','python','sql','html','css','json','bash',part.lang]))lang.add(new Option(key||'代码块',key));
      lang.value=part.lang;lang.setAttribute('aria-label','代码语言');
      bar.append(lang,button('复制代码',async()=>{
        try{await navigator.clipboard.writeText(code.value);message('代码已复制。');}
        catch{code.select();message('请按 Ctrl+C 复制。');}
      }),remove);
      grid.className='code-grid';grid.append(gutter,code);block.append(grid);
      code.value=part.text;code.wrap='off';code.spellcheck=false;code.setAttribute('aria-label','代码内容');
      function resize(){
        const count=code.value.split('\n').length;
        gutter.textContent=Array.from({length:count},(_,j)=>j+1).join('\n');
        code.style.height=Math.max(80,count*24+20)+'px';
      }
      resize();
      code.oninput=lang.onchange=()=>{
        part.raw=fence+lang.value+'\n'+code.value+'\n'+fence;
        sync();position();resize();
      };
      code.onkeydown=e=>{
        if(e.key==='Tab'&&!e.shiftKey){e.preventDefault();code.setRangeText('  ',code.selectionStart,code.selectionEnd,'end');code.oninput();}
      };
      if(part===initial)code.focus();
    }else{
      const table=node('table'),wrap=node('div'),rows=part.rows;
      wrap.className='sheet';wrap.append(table);block.append(wrap);
      function update(){
        const all=[rows[0],part.separator,...rows.slice(1)];
        part.raw=all.map(r=>'| '+r.join(' | ')+' |').join('\n');
        sync();position();
      }
      function draw(){
        table.style.minWidth=rows[0].length*120+'px';
        table.replaceChildren();
        rows.forEach((row,r)=>{
          const tr=node('tr');table.append(tr);
          row.forEach((value,c)=>{
            const cell=node(r?'td':'th'),input=node('input');
            input.value=value;input.setAttribute('aria-label','第'+(r+1)+'行 第'+(c+1)+'列');
            input.oninput=()=>{row[c]=input.value.replaceAll('|','&#124;');update();};
            input.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();table.rows[r+1]?.cells[c].firstChild.focus();}};
            cell.append(input);tr.append(cell);
          });
        });
      }
      function alter(label,action){return button(label,()=>{action();update();draw();});}
      bar.append(node('span','表格'),alter('＋ 行',()=>rows.push(rows[0].map(()=>''))),
        alter('＋ 列',()=>{rows.forEach(r=>r.push(''));part.separator.push('---');}),
        alter('减行',()=>{if(rows.length>1 && confirm('删除最后一行？'))rows.pop();}),
        alter('减列',()=>{if(rows[0].length>1 && confirm('删除最后一列？')){rows.forEach(r=>r.pop());part.separator.pop();}}),remove);
      draw();
      if(part===initial)table.rows[1].cells[0].firstChild.focus();
    }
  });
  if(parts.at(-1).type!=='text')addSpace(parts.length);
}
