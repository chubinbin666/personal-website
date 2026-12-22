import assert from 'node:assert/strict';
import {serveGuide} from '../server/guide.mjs';
import worker from '../server/worker.mjs';
import {onRequest} from '../functions/api/yonghegong.js';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
const path = '/api/yonghegong';
const env = {GUIDE_OWNER_ID:'owner'};
const request = token => new Request('http://localhost'+path, {
  headers:token ? {Authorization:'Bearer '+token} : {}
});
const auth = async (url, options) => {
  assert.equal(new URL(url).pathname,'/auth/v1/user');
  const token = options.headers.authorization.split(' ')[1];
  if (token === 'offline') throw Error();
  if (!['owner','other'].includes(token)) return new Response(null,{status:401});
  return Response.json({id:token});
};
for (const [token,status] of [[null,401],['invalid',401],['offline',503],['other',403],['owner',200]]) {
  const response = await serveGuide(request(token),env,auth);
  assert.equal(response.status,status);
  assert.match(response.headers.get('Cache-Control'),/no-store/);
  const body = await response.text();
  if (status === 503) assert.deepEqual(JSON.parse(body),{code:'auth_unavailable'});
  else if (status !== 200) assert.equal(body,'');
  else assert.match(body,/愿望达成后的感恩话术/);
}
const missing = await serveGuide(request('owner'),{},auth);
assert.equal(missing.status,503);
assert.deepEqual(await missing.json(),{code:'guide_config_missing'});
assert.equal((await worker.fetch(request(),env)).status,401);
assert.equal((await onRequest({request:request(),env})).status,401);
assert.equal((await worker.fetch(new Request('http://localhost/notes/'),
  {ASSETS:{fetch:()=>42}})),42);
const originalFetch = globalThis.fetch;
try {
  globalThis.fetch = function (url, options) {
    assert.equal(this, globalThis);
    return auth(url, options);
  };
  assert.equal((await serveGuide(request('owner'),env)).status,200);
} finally {
  globalThis.fetch = originalFetch;
}
console.log('Server authorization OK');
if (process.argv.includes('--fixture')) {
  const server=createServer(async (req,res)=>{
    if(req.url===path){
      const r=await serveGuide(new Request('http://localhost'+path,{headers:req.headers}),env,auth);
      res.writeHead(r.status,Object.fromEntries(r.headers));
      res.end(await r.text());
      return;
    }
    const file=new URL(req.url,'http://localhost').pathname.replace(/\/$/,'/index.html');
    if(file==='/temple.svg'){res.writeHead(200,{'Content-Type':'image/svg+xml'}).end(await readFile('public/temple.svg'));return;}
    if(!/^\/(?:life\/yonghegong|notes)\/[\w.-]+$/.test(file)){
      res.writeHead(404).end();return;
    }
    try {
      const data=await readFile('public'+file);
      res.setHeader('Content-Type',file.endsWith('.js')?'text/javascript':file.endsWith('.css')?'text/css':'text/html');
      res.end(data);
    } catch {res.writeHead(404).end();}
  });
  server.listen(0,'127.0.0.1',()=>console.log(server.address().port));
}
