const $ = s => document.querySelector(s);
$('time').textContent = new Date().toLocaleDateString('zh-CN', {dateStyle:'full'});
const modules = [
  ['专注计时','工具','开启一段 25 分钟的专注时间','14735d','M9 2h6m-3 0v4m6 2 2-2M12 10v5m8-1a8 8 0 1 1-16 0 8 8 0 1 1 16 0','计时仅在本页运行，关闭窗口后重置。'],
  ['个人笔记','知识','记录灵感，整理日常想法','436dc1','M13 4H4v16h16v-9M10 11l9-9 3 3-9 9-4 1z','仅限白名单账号。'],
  ['知识库','知识','归档文档，建立知识索引','a16120','M3 4h7v16H3zM13 5l5-1 4 15-5 1zM3 9h7','计划按分类和标签管理文档，支持全文检索。'],
  ['学习中心','学习','浏览 SQL、Python 与数据分析学习路径','7952af','M2 9l10-5 10 5-10 5zM6 11v6q6 5 12 0v-6M22 9v7','示例路径 · 数据分析入门\n\n01　SQL 查询与分组汇总\n02　Python 数据清洗\n03　BI 可视化与指标解读\n\n练习与进度记录规划中。'],
  ['项目管理','工具','梳理项目进度与里程碑','b55d47','M3 5h7l2 3h9v12H3zM3 11h18','计划按项目记录任务、里程碑和代码仓库。'],
  ['Skill 管理','学习','整理技能清单与使用说明','217e95','M12 2l10 6-10 6L2 8zM2 12l10 6 10-6M2 16l10 6 10-6','计划管理技能版本、使用说明和评估记录。']
];
let category = '全部';
const search = $('input');
function route() {
  const key=location.hash || '#home';
  document.querySelectorAll('nav a').forEach(a=>a.classList.toggle('active',a.hash===key));
  category='全部';
  search.value='';
  render();
}
function features() {
  const section=$('#featured');
  section.replaceChildren();
  for(const project of projects){
    const {id,group,title,summary,keywords,image,url,action}=project;
    if(['#travel','#recipes'].includes(location.hash) && '#'+id!==location.hash && !search.value)continue;
    if(!(title+summary+keywords+group).toLowerCase().includes(search.value.trim().toLowerCase()))continue;
    const link=document.createElement(url?'a':'button');
    link.className='feature'+(id==='recipes'?' food':'');
    if(url){
      link.href=url;
      link.target='_blank';
      link.rel='noopener noreferrer';
    } else link.onclick=()=>{
      $('#title').textContent=title;
      $('#body').textContent=project.details;
      const map=document.createElement('a');
      map.href=project.map;
      map.textContent='在高德地图查看 ↗';
      map.rel='noopener noreferrer';
      map.target='_blank';
      $('#body').append(map);
      dialog.showModal();
    };
    const illustration=new Image();
    illustration.src=image;
    illustration.alt='';
    link.append(illustration);
    for(const [tag,text] of [['small',group],['b',title],['span',summary],['em',action]]){
      const el=document.createElement(tag);
      el.textContent=text;
      link.append(el);
    }
    section.append(link);
  }
}
window.addEventListener('hashchange',route);
for (const name of ['全部','知识','学习','工具']) {
  const button = document.createElement('button');
  button.textContent = name;
  button.onclick = () => { category = name; render(); };
  $('#filters').append(button);
}
function render() {
  features();
  for (const b of $('#filters').children) b.setAttribute('aria-pressed', b.textContent === category);
  const grid = $('#grid');
  grid.replaceChildren();
  modules.forEach(([name,type,desc,color,path],i) => {
    if (category !== '全部' && category !== type) return;
    if (!(name+desc+type).toLowerCase().includes(search.value.trim().toLowerCase())) return;
    const card = document.createElement('button');
    card.className = 'card';
    card.innerHTML = `<span>${i===0?'开始专注 ↗':i===3?'查看示例 ↗':'规划中'}</span>
      <svg aria-hidden="true" viewBox="0 0 24 24" style="background:#${color}14" stroke="#${color}" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round" fill="none"><path d="${path}"/></svg>
      <b>${name}</b><p>${desc}</p>`;
    card.onclick = () => openModule(i);
    if (i===1) { card.querySelector("span").textContent="进入 ↗"; card.onclick=()=>location.assign("./notes/"); }
    grid.append(card);
  });
  if (!grid.childElementCount && !$('#featured').childElementCount) {
    const reset = document.createElement('button');
    reset.textContent = '未找到模块，清除筛选';
    reset.onclick = () => { category='全部'; search.value=''; render(); search.focus(); };
    grid.append(reset);
  }
}
const dialog = $('dialog');
function openModule(i) {
  $('#title').textContent = modules[i][0];
  $('#body').textContent = modules[i][5];
  if (i===0) timer();
  dialog.showModal();
}
function timer() {
  $('#body').insertAdjacentHTML('beforeend','<div id="clock">25:00</div><button id="toggle">开始</button><button id="reset">重置</button>');
  let remaining=1500000, end, interval;
  const toggle = $('#toggle');
  function stop() {
    clearInterval(interval);
    interval=null;
    toggle.textContent='开始';
  }
  function tick() {
    remaining=Math.max(0,end-Date.now());
    const s=Math.ceil(remaining/1000);
    $('#clock').textContent=[Math.floor(s/60),s%60].map(v=>String(v).padStart(2,'0')).join(':');
    if (!s) { stop(); $('#clock').textContent='已完成'; }
  }
  toggle.onclick=()=>{
    if (interval) { tick(); stop(); return; }
    end=Date.now()+(remaining||1500000);
    toggle.textContent='暂停';
    interval=setInterval(tick,250);
    tick();
  };
  $('#reset').onclick=()=>{ stop(); remaining=1500000; $('#clock').textContent='25:00'; };
  dialog.onclose=stop;
}
search.oninput=render;
document.addEventListener('keydown',e=>{
  if (e.key==='/' && !dialog.open && e.target!==search) { e.preventDefault(); search.focus(); }
});
route();
