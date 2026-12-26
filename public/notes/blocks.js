// Keep Markdown as the only persisted document. Unedited blocks retain their original source.
const fence='```';
const commands=[
 ['heading','H1','一级标题'],['h2','H2','二级标题'],['h3','H3','三级标题'],
 ['ordered','1.','有序列表'],['list','•','无序列表'],['code','{ }','代码块'],
 ['table','▦','表格'],['todo','☑','待办'],['bold','B','加粗'],['wiki','↗','双链'],['quote','❝','引用'],['callout','💡','提示块'],['warning','⚠','警告块'],['divider','—','分割线'],['literal','/','输入斜杠']
];
commands.push(...Object.entries(studioTypes).map(([key,[label]])=>[key,'＋',label]),['excel','X','导入 Excel']);
function initBlocks(){
  document.addEventListener('selectionchange',()=>document.activeElement?.capture?.());
  $('format').addEventListener('mousedown',e=>{if(e.target.closest('[data-format]'))e.preventDefault();});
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
  document.addEventListener('scroll',e=>{if(!mobileLayout.matches && e.target!==$('slash'))hideSlash();},true);
  window.addEventListener('resize',()=>{if(!mobileLayout.matches)hideSlash();});
  $('body').onkeydown=slashKey;
  document.addEventListener('beforeinput',mobileSlash,true);
  document.addEventListener('input',lateSlash,true);
}
function hideSlash(){
  $('slash').hidden=true;
  $('slash').replaceChildren();
}
function slashKey(e){
  if(mobileLayout.matches && e.type==='keydown' && e.key==='Unidentified')return;
  if(e.key!=='/' && e.key!=='／' || e.isComposing || e.metaKey || e.ctrlKey || e.altKey)return;
  const field=e.currentTarget,rich=field.isContentEditable;
  const pos=rich?$('body').selectionStart:field.selectionStart;
  const raw=rich?$('body').value:field.value;
  const saved=rich?getSelection().getRangeAt(0).cloneRange():null;
  if(!mobileLayout.matches && pos && !/\s/.test(raw[pos-1]))return;
  e.preventDefault();
  const menu=$('slash');
  const mirror=node('div',raw.slice(0,pos)),marker=node('span','|');
  mirror.append(marker,raw.slice(pos));
  const css=getComputedStyle(field),rect=field.getBoundingClientRect();
  Object.assign(mirror.style,{position:'fixed',visibility:'hidden',left:rect.left+'px',top:rect.top+'px',
    width:field.clientWidth+'px',font:css.font,padding:css.padding,lineHeight:css.lineHeight,whiteSpace:'pre-wrap',overflowWrap:'break-word'});
  document.body.append(mirror);
  const caret=saved?.getClientRects()[0]||marker.getBoundingClientRect();
  function resume(){
    hideSlash();field.focus({preventScroll:true});
    if(saved){getSelection().removeAllRanges();getSelection().addRange(saved);field.capture();}
  }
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
      const aliases={code:'daima snippet',table:'biaoge grid excel',heading:'biaoti',todo:'daiban task',list:'liebiao bullet',wiki:'link'};
      if(!(key+name+icon+(aliases[key]||'')).toLowerCase().includes(input.value.toLowerCase()))continue;
      const b=button(name,()=>{
        resume();
        if(Object.hasOwn(studioTypes,key))studioDialog(key);
        else if(key==='excel')importBook();
        else if(key==='divider')insert('\n---\n');
        else if(key==='literal')insert('/');
        else $('format').onclick({target:{dataset:{format:key}}});
      });
      const symbol=node('span',icon);symbol.setAttribute('aria-hidden','true');
      b.prepend(symbol);items.append(b);
    }
    select();
  }
  input.oninput=()=>{input.value=input.value.replace(/^[／/]+/,'');populate();};
  input.onkeydown=event=>{
    if(event.isComposing)return;
    if(event.key==='Escape'){resume();}
    if(event.key==='Enter'){event.preventDefault();items.children[index]?.click();}
    if(['ArrowDown','ArrowUp'].includes(event.key)&&items.children.length){
      event.preventDefault();index=(index+(event.key==='ArrowDown'?1:-1)+items.children.length)%items.children.length;select();
    }
  };
  populate();
  if(mobileLayout.matches){
    input.placeholder='筛选命令';
    menu.querySelector('div').onmousedown=e=>e.preventDefault();
    placeSlash();
  }else input.focus({preventScroll:true});
}
async function insertBlock(type){
  $('source').setAttribute('aria-pressed','false');$('source').textContent='源码';
  const body=$('body'), start=body.selectionStart,end=body.selectionEnd;
  const selected=body.value.slice(start,end);
  const before=start && body.value[start-1]!=='\n'?'\n':'';
  const after=body.value[end]==='\n'?'':'\n';
  const raw=type==='code'?fence+'\n'+selected+'\n'+fence:'| 项目 | 说明 |\n| --- | --- |\n|  |  |\n|  |  |';
  if(type==='table' && selected && !await ask('用空白表格替换选中文字？'))return;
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
    const file=parseAttachment(lines[i]);
    if(file){
      part={type:'file',...file};
      i++;
    }else if(match){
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
      const meta=lines[i]?.startsWith('<!--sj:')&&lines[i].endsWith('-->')?lines[i++]:null;
      part={type:'table',rows,separator,meta:sheetMeta(meta,rows[0].length)};
    }else{i++;continue;}
    if(start>plain)parts.push({type:'text',raw:lines.slice(plain,start).join('\n')});
    parts.push({...part,raw:lines.slice(start,i).join('\n')});plain=i;
  }
  if(plain<lines.length)parts.push({type:'text',raw:lines.slice(plain).join('\n')});
  return parts;
}
function buildEditor(start,end=start,activate){
  if($('block-plus'))$('block-plus').hidden=true;
  hideSlash();
  const box=$('blocks'),body=$('body'),parts=splitDocument(body.value);
  releaseFiles();box.replaceChildren();
  box.hidden=body.hidden || $('source').getAttribute('aria-pressed')==='true';
  body.classList.toggle('source-only',!box.hidden);
  if(box.hidden)return;
  const offset=p=>parts.slice(0,parts.indexOf(p)).reduce((n,x)=>n+x.raw.length+1,0);
  function sync(){
    body.value=parts.map(p=>p.raw).join('\n');
    changed();
  }
  const initial=parts.find(p=>offset(p)===activate);
  function addSpace(index){
    const field=node('div');
    let part=parts[index]?.type==='text'?parts[index]:null;
    const base=()=>part?offset(part):index===0?0:body.value.length;
    field.dataset.start=base();
    box.append(field);
    setupProse(field,part?.raw||'',base,text=>{
      if(!part){part={type:'text'};parts.splice(index===0?0:parts.length,0,part);}
      part.raw=text;sync();
    });
    if(part && start>=base() && start<=base()+part.raw.length)field.restore(start-base(),end-base());
  }
  if(parts[0].type!=='text')addSpace(0);
  parts.forEach((part,i)=>{
    if(part.type==='text'){addSpace(i);return;}
    const block=node('section'),bar=node('div');
    block.dataset.start=offset(part);
    block.className='document-block';bar.className='block-bar';
    box.append(block);block.append(bar);
    const remove=button('移除',async()=>{
      if(!await ask('移除此内容块？'))return;
      parts.splice(parts.indexOf(part),1);sync();buildEditor();
    });
    function position(){body.setSelectionRange(offset(part)+part.raw.length,offset(part)+part.raw.length);}
    block.addEventListener('focusin',position);
    if(part.type==='file'){
      const slider=node('input'),holder=node('div');
      slider.type='range';slider.min=20;slider.max=100;slider.value=part.width;
      slider.setAttribute('aria-label','图片宽度');slider.hidden=true;
      const align=node('select'),caption=node('input');
      for(const [key,label] of [['left','居左'],['center','居中'],['right','居右']])align.add(new Option(label,key));
      align.value=part.align;align.setAttribute('aria-label','图片对齐');
      caption.placeholder='添加图片说明';caption.maxLength=180;caption.value=part.caption;
      caption.setAttribute('aria-label','图片说明');caption.hidden=align.hidden=true;
      function layout(){
        holder.style.width=slider.value+'%';holder.dataset.align=align.value;
      }
      layout();
      slider.oninput=align.onchange=caption.oninput=()=>{
        layout();
        const extra=caption.value||align.value!=='left'?'|'+align.value+'|'+encodeURIComponent(caption.value.toWellFormed()):'';
        part.raw='[[附件:'+part.id+'|'+slider.value+extra+']]';sync();position();
      };
      bar.append(node('span','附件'),slider,align,remove);block.append(holder,caption);
      fetchFile(part.id,holder).then(()=>{
        const img=holder.querySelector('img');
        caption.hidden=align.hidden=slider.hidden=!img;
        if(img)bar.insertBefore(button('修图',()=>editPhoto(img,id=>{
          part.id=id;slider.oninput();buildEditor();
        })),remove);
      });
    }else if(part.type==='code'&&studioKey(part.lang)){
      const key=studioKey(part.lang),host=node('section');
      bar.append(node('span',studioTypes[key][0]),button('编辑内容',()=>studioDialog(key,part.text,raw=>{
        part.raw=raw;sync();buildEditor();
      })),remove);
      block.append(host);renderStudio(host,key,part.text);
    }else if(part.type==='code'){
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
      codeTools(code,bar,grid,block);
      if(part===initial)code.focus();
    }else{
      const table=node('table'),wrap=node('div'),rows=part.rows;
      wrap.className='sheet';wrap.append(table);block.append(wrap);
      function update(){
        const all=[rows[0],part.separator,...rows.slice(1)];
        part.raw=all.map(r=>'| '+r.join(' | ')+' |').join('\n');
        part.raw+='\n<!--sj:'+JSON.stringify(part.meta)+'-->';
        sync();position();
      }
      function draw(){
        table.style.minWidth=rows[0].length*120+'px';
        table.replaceChildren();
        rows.forEach((row,r)=>{
          const tr=node('tr');table.append(tr);
          row.forEach((value,c)=>{
            const cell=node(r?'td':'th'),input=node('input');
            input.value=value.replaceAll('&#124;','|');input.setAttribute('aria-label','第'+(r+1)+'行 第'+(c+1)+'列');
            input.oninput=()=>{row[c]=input.value.replaceAll('|','&#124;');update();};
            input.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();table.rows[r+1]?.cells[c].firstChild.focus();}};
            cell.append(input);tr.append(cell);
            if(!c){const grip=node("span");grip.className="row-grip";cell.append(grip);}
            if(!r){const grip=node('span');grip.className='grip';cell.append(grip);}
          });
        });
        layoutSheet(table,part.meta.widths,part.meta.merges);
        sheetView(table,rows,part.meta,true);
      }
      table.addEventListener('change',()=>sheetView(table,rows,part.meta,true));
      bar.append(remove);
      sheetControls(table,bar,rows,part.separator,part.meta,update,draw);
      draw();
      if(part===initial)table.rows[1].cells[0].firstChild.focus();
    }
    bar.append(button('块操作',()=>{
      const menu=panel('内容块'),index=parts.indexOf(part);
      const finish=()=>{closePanel();sync();buildEditor();};
      menu.append(button('复制一份',()=>{
        if(body.value.length+part.raw.length+1>body.maxLength)return message('正文过长。');
        parts.splice(index+1,0,{raw:part.raw});finish();
      }));
      for(const [label,d] of [['上移',-1],['下移',1]]){
        let target=index+d;
        while(parts[target]?.type==='text'&&!parts[target].raw.trim())target+=d;
        if(parts[target])menu.append(button(label,()=>{
          [parts[index],parts[target]]=[parts[target],parts[index]];finish();
        }));
      }
      if(part.type==='table')menu.append(button('转为纯文本',()=>{
        part.raw=part.rows.map(row=>row.join('  ')).join('\n');
        finish();
      }));
    }));
  });
  if(parts.at(-1).type!=='text')addSpace(parts.length);
}
