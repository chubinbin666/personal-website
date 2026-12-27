import {mkdirSync,cpSync,readFileSync,writeFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
process.chdir(fileURLToPath(new URL('.',import.meta.url)))
const out=resolve(process.argv[2]||'dist')
mkdirSync(out,{recursive:true})
for(const path of ['index.html','style.css','main.mjs','chat.mjs','output.mjs','model-center.mjs','profile-form.mjs','skill-kit.mjs','mcp-panel.mjs','weekly.mjs','chat-store.mjs','chat.css','state.mjs','assets','../commands/templates.mjs','../commands/adapters.mjs']){
  cpSync(path,out+'/'+path.split('/').pop(),{recursive:true})
}
const templates=['notes','travel'].map(name=>readFileSync('../commands/skills/'+name+'/SKILL.md','utf8'))
const notes=!!process.env.CBB_NOTES_DIST && !!process.argv[2]
if(notes)for(const path of ['notes.html','vendor']){
  cpSync(resolve(process.env.CBB_NOTES_DIST,path),out+'/'+path,{recursive:true})
}
writeFileSync(out+'/bundle.mjs','export default '+JSON.stringify({templates,notes}))
