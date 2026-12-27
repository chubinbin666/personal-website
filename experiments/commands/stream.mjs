import {request,translator} from './protocols.mjs'
// Only a fixed upstream. Browser requests never choose a URL or supply provider credentials.
export function models(env){
  if(!env.LAB_MODEL_KEY||!env.LAB_MODEL)return []
  return [...new Set([env.LAB_MODEL,...(env.LAB_MODELS||'').split(',')].map(s=>s.trim())
    .filter(s=>/^[a-zA-Z0-9_.:-]{1,100}$/.test(s)))].slice(0,20)
}

export async function* streamAnswer(env,{model,history,command},signal,send=fetch,profile){
  const legacy=model.startsWith('deepseek/')
  profile??=legacy?{provider:'DeepSeek',url:'https://api.deepseek.com/chat/completions',secret:env.LAB_DEEPSEEK_KEY,model:model.slice(9)}:
    {provider:'OpenAI',url:'https://api.openai.com/v1/responses',secret:env.LAB_MODEL_KEY,model}
  const translate=['Claude','Gemini'].includes(profile.provider)?translator(profile.provider):null
  const ds=!translate&&profile.provider!=='OpenAI'
  const messages=[...history.map(({role,content})=>({role,content})),{role:'user',content:command}]
  const instructions='仅回答问题。没有网站写权限、浏览器或工具。不要声称已执行操作。'
  const {url,headers,body}=request(profile,messages,instructions)
  const response=await send(url,{method:'POST',redirect:'error',signal:AbortSignal.any([signal,AbortSignal.timeout(45000)]),
    headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify(body)})
  let usage,finished=false
  function complete(u){
    const input=u?.input_tokens??u?.prompt_tokens,output=u?.output_tokens??u?.completion_tokens
    const result={done:true,tokens:Number.isSafeInteger(u?.total_tokens)&&u.total_tokens>=0?u.total_tokens:null}
    if([input,output].every(n=>Number.isSafeInteger(n)&&n>=0&&n<1e9))result.usage={input,output}
    return result
  }
  if(!response.ok){
    const reason=({401:'密钥未通过验证',403:'模型访问被拒绝',404:'服务地址或模型 ID 不存在',429:'请求过于频繁或供应商额度不足'})[response.status]
    throw Object.assign(Error(reason||'模型服务暂时不可用'),{status:502})
  }
  let buffer='',size=0
  for await(const part of response.body.pipeThrough(new TextDecoderStream())){
    buffer+=part
    if(buffer.length>512000)throw Error()
    let end
    while((end=buffer.indexOf('\n'))>=0){
      const line=buffer.slice(0,end).trim()
      buffer=buffer.slice(end+1)
      if(!line.startsWith('data:'))continue
      const data=line.slice(5).trim()
      if(ds&&data==='[DONE]'){
        if(!finished||!size)throw Error()
        yield complete(usage)
        return
      }
      const event=JSON.parse(data)
      if(translate){
        const {text,end,input,output}=translate(event)
        if(text){
          if(typeof text!=='string'||(size+=text.length)>8000)throw Error()
          yield {delta:text}
        }
        if(end){
          if(!size)throw Error()
          yield complete({input_tokens:input,output_tokens:output,total_tokens:input+output})
          return
        }
        continue
      }
      if(ds){
        if(event.error)throw Error()
        const choice=event.choices?.[0]
        const delta=choice?.delta?.content
        if(delta){
          if(typeof delta!=='string'||(size+=delta.length)>8000)throw Error()
          yield {delta}
        }
        if(choice?.finish_reason)finished=choice.finish_reason==='stop'
        if(event.usage)usage=event.usage
        continue
      }
      if(event.type==='response.output_text.delta'){
        if(typeof event.delta!=='string'||(size+=event.delta.length)>8000)throw Error()
        yield {delta:event.delta}
      }else if(event.type==='response.completed'){
        if(!size||event.response?.status!=='completed')throw Error()
        yield complete(event.response.usage)
        return
      }else if(['error','response.failed','response.incomplete'].includes(event.type))throw Error()
    }
  }
  throw Error()
}
