// Only a fixed upstream. Browser requests never choose a URL or supply provider credentials.
export function models(env){
  if(!env.LAB_MODEL_KEY||!env.LAB_MODEL)return []
  return [...new Set([env.LAB_MODEL,...(env.LAB_MODELS||'').split(',')].map(s=>s.trim())
    .filter(s=>/^[a-zA-Z0-9_.:-]{1,100}$/.test(s)))].slice(0,20)
}

export async function* streamAnswer(env,{model,history,command},signal,send=fetch){
  const response=await send('https://api.openai.com/v1/responses',{
    method:'POST',redirect:'error',signal:AbortSignal.any([signal,AbortSignal.timeout(45000)]),
    headers:{Authorization:'Bearer '+env.LAB_MODEL_KEY,'Content-Type':'application/json'},
    body:JSON.stringify({model,store:false,stream:true,max_output_tokens:1000,
      instructions:'仅回答问题。没有网站写权限、浏览器或工具。不要声称已执行操作。',
      input:[...history.map(({role,content})=>({role,content})),{role:'user',content:command}]})
  })
  if(!response.ok)throw Error()
  let buffer='',size=0
  for await(const part of response.body.pipeThrough(new TextDecoderStream())){
    buffer+=part
    if(buffer.length>512000)throw Error()
    let end
    while((end=buffer.indexOf('\n'))>=0){
      const line=buffer.slice(0,end).trim()
      buffer=buffer.slice(end+1)
      if(!line.startsWith('data:'))continue
      const event=JSON.parse(line.slice(5))
      if(event.type==='response.output_text.delta'){
        if(typeof event.delta!=='string'||(size+=event.delta.length)>8000)throw Error()
        yield {delta:event.delta}
      }else if(event.type==='response.completed'){
        if(!size||event.response?.status!=='completed')throw Error()
        const tokens=event.response.usage?.total_tokens
        yield {done:true,tokens:Number.isSafeInteger(tokens)&&tokens>=0?tokens:null}
        return
      }else if(['error','response.failed','response.incomplete'].includes(event.type))throw Error()
    }
  }
  throw Error()
}
