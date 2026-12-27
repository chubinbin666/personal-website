// Run only against a fresh in-memory PGlite instance. No network or project credentials.
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
const {PGlite}=createRequire(import.meta.url)(process.env.PGLITE_MODULE||'@electric-sql/pglite')
const db=new PGlite()
const ids=['01','02','03'].map(i=>'10000000-0000-4000-8000-0000000000'+i)
const [a,b,c]=ids
const exec=sql=>db.exec(sql)
const rows=async sql=>(await db.query(sql)).rows
const login=id=>exec("select set_config('test.uid','"+id+"',false); set role authenticated")
await exec(`create role authenticated;create role anon;create schema auth;
create table auth.users(id uuid primary key);
create function auth.uid() returns uuid language sql stable as $$select current_setting('test.uid',true)::uuid$$;
grant usage on schema auth to authenticated;
insert into auth.users values ('${a}'),('${b}'),('${c}')`)
for(const file of ['202612210001_private_notes','202612270001_workspace_sync'])
  await exec(readFileSync(new URL('../supabase/migrations/'+file+'.sql',import.meta.url),'utf8'))
await exec(`insert into notes_members values ('${a}'),('${b}');set role anon`)
await assert.rejects(rows('select * from workspace_sync'))
await login(c)
await assert.rejects(exec("insert into workspace_sync(payload) values ('{}')"))
await login(a)
const insert="insert into workspace_sync(payload) values ('{}') returning revision"
const [{revision}]=await rows(insert)
await assert.rejects(rows(insert))
await assert.rejects(exec("update workspace_sync set payload=repeat('字',350000)"))
await assert.rejects(exec("update workspace_sync set owner_id='"+b+"'"))
const change="update workspace_sync set payload='[]' where revision='"+revision+"' returning revision"
assert.notEqual((await rows(change))[0].revision,revision)
assert.equal((await rows(change)).length,0)
await login(b)
assert.deepEqual(await rows('select * from workspace_sync'),[])
assert.deepEqual(await rows("update workspace_sync set payload='[]' returning owner_id"),[])
assert.deepEqual(await rows("delete from workspace_sync returning owner_id"),[])
await rows(insert)
await login(a)
assert.deepEqual(await rows("delete from workspace_sync returning owner_id"),[{owner_id:a}])
await db.close()
console.log('PASS isolation, grants, size, revision conflict, delete')
