// Share the existing workbench storage adapter, including its expiry callbacks.
const get = id => document.getElementById(id);
const login = get('login');
const logout = get('logout');
let revision = 0;
let client;

function message(text) {
  get('msg').textContent = text;
}

function clear() {
  revision++;
  get('content').replaceChildren();
  get('gate-panel').hidden = false;
  logout.hidden = true;
  login.hidden = false;
  login.reset();
}

async function openGuide() {
  const current = ++revision;
  const {data, error} = await client.auth.getSession();
  if (revision !== current) return;
  if (error || !data.session) {
    clear();
    message('');
    return;
  }
  login.hidden = true;
  logout.hidden = false;
  const response = await fetch('/api/yonghegong', {
    headers: {Authorization: 'Bearer ' + data.session.access_token},
    cache: 'no-store', redirect: 'error'
  });
  if (revision !== current) return;
  if (response.status === 403) return message('当前账号无权查看，请退出后切换账号。');
  if (response.status === 401) return message('登录已失效，请退出后重新登录。');
  if (response.status === 503) {
    const {code} = await response.json().catch(() => ({}));
    if (code === 'guide_config_missing') return message('指南权限配置未加载（G01）。');
    if (code === 'auth_unavailable') return message('指南服务暂时无法连接身份验证（G02）。');
  }
  if (!response.ok) throw Error();
  const {html} = await response.json();
  if (revision !== current || !loginStorage.getItem(sessionKey)) return;
  // Only the fixed, reviewed server template is inserted. Do not execute its scripts.
  const doc = new DOMParser().parseFromString(html, 'text/html');
  doc.querySelectorAll('script').forEach(script => script.remove());
  get('content').replaceChildren(...doc.body.children);
  get('gate-panel').hidden = true;
  message('');
  initGuide();
  document.getElementById(location.hash.slice(1))?.scrollIntoView();
}

function unavailable() {
  message('暂时无法验证访问权限，请稍后刷新重试。');
}

login.onsubmit = async event => {
  event.preventDefault();
  const button = login.querySelector('button');
  button.disabled = true;
  message('正在登录…');
  try {
    const password = get('password').value;
    get('password').value = '';
    const remember = get('remember').checked;
    forgetDevice();
    const {error} = await client.auth.signInWithPassword({email:get('email').value.trim(), password});
    if (error) return message('登录失败，请检查邮箱、密码和网络。');
    const value = sessionStorage.getItem(sessionKey);
    if (remember && value) {
      rememberDevice(true);
      loginStorage.setItem(sessionKey, value);
    }
    await openGuide();
  } catch { unavailable(); }
  finally { button.disabled = false; }
};

logout.onclick = async () => {
  clear();
  login.hidden = true;
  try {
    const {error} = await client.auth.signOut({scope:'local'});
    message(error ? '本机已退出，服务端撤销未确认。' : '已退出登录。');
  } catch { message('本机已退出，服务端撤销未确认。'); }
  finally { forgetDevice(); login.hidden = false; }
};

window.addEventListener('pagehide', clear);
window.addEventListener('pageshow', event => {
  if (event.persisted) location.reload();
});
try {
  client = supabase.createClient('https://wqfpfhxquviecghyklox.supabase.co',
    'sb_publishable_UX8ZK9BYCArAwyB4PWc9AQ_uKBCC6gy',
    {auth:{storage:loginStorage, storageKey:sessionKey, detectSessionInUrl:false}});
  client.auth.onAuthStateChange(event => {
    if (event === 'SIGNED_OUT') clear();
  });
  openGuide().catch(unavailable);
} catch { unavailable(); }
