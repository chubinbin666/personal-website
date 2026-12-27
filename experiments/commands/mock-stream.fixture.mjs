// Test fixture only. Never contacts a model provider.
globalThis.fetch=async(url,options)=>{
  if(url.endsWith('/models'))return Response.json({data:[{id:'test'}]})
  const {input}=JSON.parse(options.body)
  if(url!=='https://api.openai.com/v1/responses'||input.some(x=>x.content.includes('家电')))throw Error()
  return new Response('data: '+JSON.stringify({type:'response.output_text.delta',delta:'收到 '+input.length+' 条消息'})+
    '\n\ndata: {"type":"response.completed","response":{"status":"completed","usage":{"input_tokens":11,"output_tokens":20,"total_tokens":31}}}\n\n')
}
await import('./server.mjs')
