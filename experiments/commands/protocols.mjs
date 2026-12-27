// Translate provider-specific streaming events to the existing text/usage protocol.
export function request(profile,messages,instructions){
  const {provider,model,secret,url}=profile
  const system={role:'system',content:instructions}
  if(provider==='Claude')return {url,headers:{'x-api-key':secret,'anthropic-version':'2023-06-01'},
    body:{model,system:instructions,messages,stream:true,max_tokens:1000}}
  if(provider==='Gemini')return {url:url+encodeURIComponent(model)+':streamGenerateContent?alt=sse',
    headers:{'x-goog-api-key':secret},body:{systemInstruction:{parts:[{text:instructions}]},
      contents:messages.map(m=>({role:m.role==='assistant'?'model':'user',parts:[{text:m.content}]})),
      generationConfig:{maxOutputTokens:1000}}}
  return {url,headers:{Authorization:'Bearer '+secret},body:provider==='OpenAI'?
    {model,store:false,stream:true,max_output_tokens:1000,instructions,input:messages}:
    {model,stream:true,max_tokens:1000,stream_options:{include_usage:true},messages:[system,...messages]}}
}

export function translator(provider){
  let input,output,finished=false
  return event=>{
    if(event.error)throw Error()
    if(provider==='Claude'){
      if(event.type==='message_start')input=event.message?.usage?.input_tokens
      if(event.type==='message_delta'){
        output=event.usage?.output_tokens
        finished=['end_turn','stop_sequence'].includes(event.delta?.stop_reason)
      }
      if(event.type==='message_stop'){
        if(!finished)throw Error()
        return {end:true,input,output}
      }
      return {text:event.delta?.type==='text_delta'?event.delta.text:''}
    }
    const c=event.candidates?.[0],u=event.usageMetadata
    if(c?.finishReason&&c.finishReason!=='STOP')throw Error()
    if(u){
      input=u.promptTokenCount
      output=Number.isInteger(u.totalTokenCount)&&Number.isInteger(input)?u.totalTokenCount-input:u.candidatesTokenCount
    }
    return {text:c?.content?.parts?.filter(p=>!p.thought).map(p=>p.text||'').join(''),end:c?.finishReason==='STOP',input,output}
  }
}
