// A small numeric grammar, with no script evaluation. References are 1-based, including the header.
function columnName(c){
  let name='';for(c++;c>0;c=Math.floor((c-1)/26))name=String.fromCharCode(65+(c-1)%26)+name;return name;
}
function address(s){
  const m=/^([A-Z]+)([1-9]\d*)$/.exec(s.toUpperCase().trim());
  if(!m)throw Error('地址无效');
  return [+m[2]-1,[...m[1]].reduce((n,x)=>n*26+x.charCodeAt(0)-64,0)-1];
}
function calculate(rows){
  const memo=new Map(),busy=new Set();
  let steps=0;
  function readCell(r,c){
    const value=rows[r]?.[c],id=r+':'+c;
    if(value===undefined||busy.has(id)||busy.size>80)throw Error('引用无效');
    if(!value.startsWith('='))return value;
    if(memo.has(id))return memo.get(id);
    busy.add(id);
    try{
      const expr=value.slice(1).toUpperCase().replace(/\s/g,'');
      const tokens=expr.match(/[A-Z]+\d*|\d+(?:\.\d+)?|[+*/:(),-]/g)||[];
      if(tokens.join('')!==expr||tokens.length>300)throw Error();
      let i=0;
      function take(t){if(tokens[i]===t){i++;return true;}return false;}
      function expect(t){if(!take(t))throw Error();}
      function number(v){if(!Number.isFinite(+v))throw Error();return +v;}
      function atom(){
        if(++steps>100000)throw Error();
        if(take('-'))return -atom();
        if(take('(')){const n=sum();expect(')');return n;}
        const t=tokens[i++];
        if(['SUM','AVERAGE','MIN','MAX','COUNT'].includes(t)){
          expect('(');const values=[];
          do{
            if(tokens[i+1]===':'){
              const [y,x]=address(tokens[i++]);i++;const [b,a]=address(tokens[i++]);
              if(y>b||x>a||b>=rows.length||a>=rows[0].length)throw Error();
              for(let j=y;j<=b;j++)for(let k=x;k<=a;k++){
                if(++steps>100000)throw Error();
                const v=readCell(j,k);if(v!==''&&Number.isFinite(+v))values.push(+v);
              }
            }else values.push(sum());
          }while(take(','));
          expect(')');
          const total=values.reduce((a,b)=>a+b,0);
          return t==='COUNT'?values.length:t==='MAX'?Math.max(...values):t==='MIN'?Math.min(...values):t==='SUM'?total:total/values.length;
        }
        if(/^\d/.test(t))return number(t);
        return number(readCell(...address(t)));
      }
      function product(){let n=atom();while(i<tokens.length){if(take('*'))n*=atom();else if(take('/'))n/=atom();else break;}return n;}
      function sum(){let n=product();while(i<tokens.length){if(take('+'))n+=product();else if(take('-'))n-=product();else break;}return n;}
      const result=number(sum());if(i!==tokens.length)throw Error();
      const formatted=String(+result.toPrecision(12));memo.set(id,formatted);return formatted;
    }finally{busy.delete(id);}
  }
  return rows.map((row,r)=>row.map((_,c)=>{try{return readCell(r,c);}catch{return '#错误';}}));
}
function plot(out,data,chart){
  out.replaceChildren();if(!chart)return;
  const [type,x,y]=chart;
  const pairs=data.slice(1).filter(row=>row[y]!==''&&Number.isFinite(+row[y])).map(row=>[row[x],+row[y]]);
  if(!pairs.length||type==='pie'&&pairs.some(p=>p[1]<0)){out.textContent='请选取数字列，饼图只支持非负数。';return;}
  const canvas=node('canvas');canvas.width=960;canvas.height=420;canvas.className='plot';out.append(canvas);
  const ctx=canvas.getContext('2d'),values=pairs.map(p=>p[1]),max=Math.max(...values,0),min=Math.min(...values,0);
  ctx.fillStyle='#fff';ctx.fillRect(0,0,960,420);ctx.fillStyle='#213952';ctx.font='bold 22px sans-serif';ctx.fillText(data[0][y],32,34);
  const sum=values.reduce((a,b)=>a+b,0),step=850/pairs.length,py=v=>335-(v-min)*240/(max-min||1);
  let angle=-Math.PI/2;
  ctx.font='18px sans-serif';
  pairs.forEach(([label,v],i)=>{
    const color=['#306dd5','#13998c','#ee9942','#9362c7','#e16e83'][i%5],px=55+step*(i+.5);
    ctx.fillStyle=color;
    if(type==='pie'){
      const end=angle+2*Math.PI*v/(sum||1);ctx.beginPath();ctx.moveTo(250,225);ctx.arc(250,225,160,angle,end);ctx.fill();angle=end;
    }else{
      if(type==='bar')ctx.fillRect(px-step*.31,py(0),step*.62,py(v)-py(0));
      else{
        ctx.strokeStyle='#306dd5';ctx.lineWidth=4;
        if(i){ctx.beginPath();ctx.moveTo(px-step,py(values[i-1]));ctx.lineTo(px,py(v));ctx.stroke();}
        ctx.beginPath();ctx.arc(px,py(v),6,0,Math.PI*2);ctx.fill();
      }
      if(i%Math.ceil(pairs.length/10)===0){
        ctx.fillStyle='#213952';ctx.textAlign='center';ctx.fillText(v,px,py(v)-10,85);ctx.fillText(label,px,380,90);
      }
    }
  });
  if(type==='pie')pairs.forEach(([name,v],i)=>{
    ctx.fillStyle=['#306dd5','#13998c','#ee9942','#9362c7','#e16e83'][i%5];
    if(i<12)ctx.fillText(name+'   '+v+'   '+(100*v/(sum||1)).toFixed(1)+'%',490,64+i*28,445);
  });
  const caption=node('details');caption.append(node('summary','图表数据 · '+pairs.length+' 项'),node('pre',pairs.map(p=>p.join('　')).join('\n')));out.append(caption);
}
function sheetView(table,rows,meta,editing){
  const cfg=meta.view||{},data=calculate(rows),wrap=table.parentElement;
  table.classList.toggle('stick-row',!!cfg.freezeRow);
  table.classList.toggle('stick-col',!!cfg.freezeCol);
  const visible=[data[0]];
  for(const [r,tr] of Array.from(table.rows).entries()){
    if(!data[r])continue;
    tr.hidden=!!r&&Array.isArray(cfg.filters)&&cfg.filters.some(f=>Array.isArray(f)&&f[1]&&!String(data[r][f[0]]??'').toLowerCase().includes(String(f[1]).toLowerCase()));
    if(r&&!tr.hidden)visible.push(data[r]);
    const height=cfg.heights?.[r];
    if(height>=36&&height<=300)tr.style.height=height+'px';
    Array.from(tr.cells).forEach((cell,c)=>{
      const style=cfg.cells?.[r+':'+c]||{},input=editing?cell.querySelector('input'):cell;
      const v=data[r][c]??'';
      if(!input)return;
      if(/^#[\da-f]{6}$/i.test(style.bg))cell.style.backgroundColor=style.bg;
      if(/^#[\da-f]{6}$/i.test(style.color))input.style.color=style.color;
      if(['left','center','right'].includes(style.align))input.style.textAlign=style.align;
      if(!editing){cell.textContent=style.type==='check'?(v==='1'?'☑':'☐'):v.replaceAll('&#124;','|');return;}
      if(rows[r][c].startsWith('=')){
        input.title=rows[r][c];
        input.onfocus=()=>{input.value=rows[r][c];input.select();};
        input.onblur=()=>sheetView(table,rows,meta,true);
        if(document.activeElement!==input)input.value=v;
      }else{input.onfocus=null;input.onblur=null;input.title='';}
      if(input.dataset.typed)return;
      if(['date','check','list'].includes(style.type)&&!rows[r][c].startsWith('=')){
        input.dataset.typed='1';
        if(style.type==='date')input.type='date';
        if(style.type==='check'){
          input.type='checkbox';input.checked=v==='1';
          input.addEventListener('input',()=>input.value=input.checked?'1':'0',true);
        }
        if(style.type==='list'){
          const choices=node('datalist');choices.id='menu-'+crypto.randomUUID();
          for(const name of String(style.choices||'').split(/[,，]/))choices.append(new Option(name,name));
          cell.append(choices);input.setAttribute('list',choices.id);
        }
      }
    });
  }
  let out=wrap.nextElementSibling;
  if(!out?.classList.contains('plot-holder')){out=node('div');out.className='plot-holder';wrap.after(out);}
  if(Array.isArray(cfg.chart))plot(out,visible,cfg.chart);else out.replaceChildren();
}
function sheetSettings(table,rows,meta,r,c,refresh){
  const cfg=meta.view??={},key=r+':'+c,cell=cfg.cells?.[key]||{};
  const box=panel('表格工具 · '+columnName(c)+(r+1));
  const opts=rows[0].map((v,i)=>[String(i),columnName(i)+' · '+v.slice(0,18)]);
  const select=(label,list,value)=>selectBox(label,list,String(value),()=>{});
  const fg=inputBox('文字颜色',cell.color||'#193b35','color'),bg=inputBox('填充颜色',cell.bg||'#ffffff','color');
  const align=select('对齐',[['left','左对齐'],['center','居中'],['right','右对齐']],cell.align||'left');
  const type=select('类型',[['text','普通'],['date','日期'],['check','复选框'],['list','下拉选项']],cell.type||'text');
  const choices=inputBox('选项用逗号分隔',cell.choices||'');
  const height=inputBox('行高',cfg.heights?.[r]||44,'range');height.min=36;height.max=300;height.value=cfg.heights?.[r]||44;
  const end=inputBox('合并到，如 C4',columnName(c)+(r+1));
  const hint=node('p');hint.setAttribute('role','alert');
  function done(){closePanel();refresh();}
  const apply=button('应用样式',()=>{
    (cfg.cells??={})[key]={color:fg.value,bg:bg.value,align:align.value,type:type.value,choices:choices.value.slice(0,300)};
    (cfg.heights??={})[r]=+height.value;done();
  });
  box.append(groupRow('文字',fg,'填充',bg,align,type),choices,groupRow('行高',height,apply),hint);
  box.append(groupRow('右下角',end,button('合并区域',()=>{
    try{
      const [b,a]=address(end.value);
      if(b<r||a<c||!rows[b]||a>=rows[0].length||b===r&&a===c)throw Error();
      if(meta.merges.some(([y,x,h,w])=>r<y+h&&b>=y&&c<x+w&&a>=x)){hint.textContent='请先拆分重叠的区域。';return;}
      meta.merges.push([r,c,b-r+1,a-c+1]);done();
    }catch{hint.textContent='请输入表格内右下角地址。';}
  }),button('拆分此格',()=>{
    const i=meta.merges.findIndex(([y,x])=>y===r&&x===c);if(i>=0)meta.merges.splice(i,1);done();
  })));
  box.append(groupRow(...[['freezeRow','首行'],['freezeCol','首列']].map(([name,label])=>button((cfg[name]?'取消冻结':'冻结')+label,()=>{cfg[name]=!cfg[name];done();}))));
  const filters=node('div'),conditions=[];
  function addFilter(col=c,word=''){
    const name=select('筛选列',opts,col),term=inputBox('包含文字',word);
    conditions.push([name,term]);filters.append(groupRow(name,term));
  }
  if(Array.isArray(cfg.filters)&&cfg.filters.length)cfg.filters.filter(Array.isArray).forEach(([x,y])=>addFilter(x,y));else addFilter();
  box.append(node('h3','筛选和排序'),filters,groupRow(button('＋ 条件',()=>addFilter()),button('同时满足',()=>{
    if(meta.merges.length){hint.textContent='请先拆分合并区域。';return;}
    cfg.filters=conditions.filter(([,t])=>t.value).map(([x,t])=>[+x.value,t.value]);done();
  }),button('清除筛选',()=>{cfg.filters=[];done();})));
  const first=select('主排序',opts,c),second=select('次排序',[['-1','无次排序'],...opts],-1);
  function sort(dir){
    if(meta.merges.length||rows.some(row=>row.some(v=>v.startsWith('=')))){hint.textContent='为保护合并与公式引用，请先拆分合并格并将公式转为数值。';return;}
    const cmp=(x,y,k)=>k<0?0:x[k].localeCompare(y[k],'zh-CN',{numeric:true});
    const rest=rows.slice(1).map((row,i)=>({row,i:i+1})).sort((a,b)=>dir*(cmp(a.row,b.row,+first.value)||cmp(a.row,b.row,+second.value)));
    const styles={},heights={};
    [{row:rows[0],i:0},...rest].forEach(({row,i},j)=>{
      rows[j]=row;
      if(cfg.heights?.[i])heights[j]=cfg.heights[i];
      row.forEach((_,k)=>{if(cfg.cells?.[i+':'+k])styles[j+':'+k]=cfg.cells[i+':'+k];});
    });
    cfg.cells=styles;cfg.heights=heights;done();
  }
  box.append(groupRow(first,second,button('升序',()=>sort(1)),button('降序',()=>sort(-1))));
  const chart=select('图形',[['bar','柱状图'],['line','折线图'],['pie','饼图']],cfg.chart?.[0]||'bar');
  const x=select('类别',opts,cfg.chart?.[1]??0),y=select('数值',opts,cfg.chart?.[2]??Math.min(1,opts.length-1));
  box.append(node('h3','图表'),groupRow(chart,'类别',x,'数值',y),groupRow(button('生成图表',()=>{cfg.chart=[chart.value,+x.value,+y.value];done();}),button('移除图表',()=>{delete cfg.chart;done();})));
  box.append(node('p','示例：=SUM(B2:B5)、=AVERAGE(B2:B5)、=B2*C2。点击结果编辑公式。'),groupRow(...['SUM','AVERAGE'].map((fn,i)=>button(i?'本列平均':'本列求和',()=>{
    if(rows.length<2||(rows.length+2)*rows[0].length>1500)return;
    const line=rows[0].map(()=>''),col=columnName(c);line[c]='='+fn+'('+col+'2:'+col+rows.length+')';rows.push(line);done();
  })),button('导出 Excel',()=>exportBook(rows,meta))));
}
async function exportBook(rows,meta){
  try{
    const book=new ExcelJS.Workbook(),sheet=book.addWorksheet('笔记'),data=calculate(rows);
    sheet.addRows(rows.map((row,r)=>row.map((v,c)=>v.startsWith('=')&&data[r][c]!=='#错误'?{formula:v.slice(1),result:+data[r][c]}:/^-?(?:0|[1-9]\d*)(?:\.\d+)?$/.test(v)&&v.length<15?+v:v.replaceAll('&#124;','|'))));
    meta.widths.forEach((w,i)=>sheet.getColumn(i+1).width=w/8);
    meta.merges.forEach(([r,c,h,w])=>sheet.mergeCells(r+1,c+1,r+h,c+w));
    download(new Blob([await book.xlsx.writeBuffer()]),'笔记表格.xlsx');
  }catch{message('Excel 导出失败，请检查表格。');}
}
function importBook(){
  const box=panel('导入 Excel'),file=inputBox('Excel 工作簿','','file'),status=node('p','读取 .xlsx 第一张表，最多 1500 格。');
  const token=generation;file.accept='.xlsx';box.append(file,status);
  file.onchange=async()=>{
    try{
      const f=file.files[0];if(!f||f.size>4000000)throw Error();
      const book=new ExcelJS.Workbook();await book.xlsx.load(await f.arrayBuffer());
      const sheet=book.worksheets[0],w=sheet.columnCount,h=sheet.rowCount;
      if(!w||!h||(h+1)*w>1500)throw Error();
      const rows=Array.from({length:h},(_,r)=>Array.from({length:w},(_,c)=>{
        const cell=sheet.getCell(r+1,c+1);
        const v=cell.isMerged&&cell.master!==cell?'':cell.formula?'='+cell.formula:cell.value instanceof Date?cell.value.toISOString().slice(0,10):cell.text;
        return String(v).replaceAll('|','&#124;').replace(/[\r\n]+/g,' ');
      }));
      rows.splice(1,0,Array(w).fill('---'));
      const text=rows.map(row=>'| '+row.join(' | ')+' |').join('\n');
      if(text.length+$('body').value.length+2>100000)throw Error();
      if(!status.isConnected||token!==generation)return;
      closePanel();insert('\n'+text+'\n');
    }catch{status.textContent='请使用 4 MB 以内、第一张表不超过 1500 格的 .xlsx 文件。';}
  };
}
function shiftSheetView(view,axis,index,delta){
  if(!view)return;
  const shifted=n=>n<index?n:n===index&&delta<0?-1:n+delta;
  const cells={};
  for(const [key,style] of Object.entries(view.cells||{})){
    const pair=key.split(':').map(Number);pair[axis]=shifted(pair[axis]);
    if(pair[axis]>=0)cells[pair.join(':')]=style;
  }
  view.cells=cells;
  if(axis===0)view.heights=Object.fromEntries(Object.entries(view.heights||{}).map(([r,h])=>[shifted(+r),h]).filter(([r])=>r>=0));
  else{
    if(Array.isArray(view.chart)){
      const [type,x,y]=view.chart;view.chart=[type,shifted(x),shifted(y)];
      if(view.chart.includes(-1))delete view.chart;
    }
    if(Array.isArray(view.filters))view.filters=view.filters.filter(Array.isArray).map(([c,t])=>[shifted(c),t]).filter(([c])=>c>=0);
  }
}
