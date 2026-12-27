import {models} from './stream.mjs'

export const deep=id=>id.startsWith('deepseek/')
export const available=env=>[
  ...models(env).filter(id=>!deep(id)),
  ...(env.LAB_DEEPSEEK_KEY?[...new Set((env.LAB_DEEPSEEK_MODELS||'').split(',').map(x=>x.trim())
    .filter(x=>/^[\w.-]{1,100}$/.test(x)))].slice(0,20).map(id=>'deepseek/'+id):[])
]
export async function discover(env,provider,send){
  const ds=provider==='DeepSeek'
  const key=ds?env.LAB_DEEPSEEK_KEY:env.LAB_MODEL_KEY
  if(!key||(!ds&&provider!=='OpenAI'))throw Error()
  const response=await send(ds?'https://api.deepseek.com/models':'https://api.openai.com/v1/models',{
    redirect:'error',signal:AbortSignal.timeout(10000),headers:{Authorization:'Bearer '+key}})
  if(!response.ok)throw Error()
  const {data}=await response.json()
  if(!Array.isArray(data))throw Error()
  return data.map(m=>m?.id).filter(id=>typeof id==='string'&&/^[\w.:-]{1,100}$/.test(id)).slice(0,200)
}

export function ledger(){
  const totals=new Map()
  return {
    report:()=>Object.fromEntries(totals),
    async *track(id,parts){
      const row=totals.get(id)||{calls:0,unknown:0,input:0,output:0}
      totals.set(id,row)
      row.calls++
      row.unknown++
      for await(const part of parts){
        if(part.done&&part.usage){
          row.input+=part.usage.input
          row.output+=part.usage.output
          row.unknown--
        }
        yield part
      }
    }
  }
}
