// Fixed browser-side expiry. Supabase verifies identity, PostgreSQL enforces access.
const sessionKey='mountain-notes';
const expiryKey='cbb:remember-until';
const week=7*24*60*60*1000;
let expiryTimer;
function forgetDevice(){
  clearTimeout(expiryTimer);
  localStorage.removeItem(expiryKey);
  localStorage.removeItem(sessionKey);
  sessionStorage.removeItem(sessionKey);
}
function enforceExpiry(){
  clearTimeout(expiryTimer);
  const raw=localStorage.getItem(expiryKey);
  if(raw===null){
    localStorage.removeItem(sessionKey);
    return;
  }
  const left=Number(raw)-Date.now();
  if(!(left>0 && left<=week)){
    forgetDevice();
    return;
  }
  expiryTimer=setTimeout(checkOpenSession,left);
}
function checkOpenSession(){
  enforceExpiry();
  if(!localStorage.getItem(sessionKey) && !sessionStorage.getItem(sessionKey)){
    if(!document.getElementById('logout').hidden){
      clear();
      message('登录已过期，请重新登录。');
    }
  }
}
function rememberDevice(remember){
  forgetDevice();
  if(remember){
    localStorage.setItem(expiryKey,String(Date.now()+week));
    enforceExpiry();
  }
}
const loginStorage={
  getItem(key){
    enforceExpiry();
    return (localStorage.getItem(expiryKey)?localStorage:sessionStorage).getItem(key);
  },
  setItem(key,value){
    enforceExpiry();
    (localStorage.getItem(expiryKey)?localStorage:sessionStorage).setItem(key,value);
  },
  removeItem(key){
    localStorage.removeItem(key);
    sessionStorage.removeItem(key);
    if(key===sessionKey) forgetDevice();
  }
};
enforceExpiry();
window.addEventListener('focus',checkOpenSession);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)checkOpenSession()});
window.addEventListener('storage',e=>{
  if(e.key===sessionKey && e.oldValue && !e.newValue)checkOpenSession();
});
