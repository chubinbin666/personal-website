// Test fixture only. Never contacts a model provider.
globalThis.fetch=async(url,options)=>{
  if(url.endsWith('/models'))return Response.json({data:[{id:'test'}]})
  const {input}=JSON.parse(options.body)
  if(url!=='https://api.openai.com/v1/responses'||input.some(x=>x.content.includes('家电')))throw Error()
  const weekly=input[0]?.content?.startsWith('请根据以下资料生成工作周报')
  if(weekly&&(input.length!==1||!input[0].content.includes('本周记录')||!input[0].content.includes('移动端目录')||input[0].content.includes('周五')))throw Error('unexpected weekly data')
  return new Response('data: '+JSON.stringify({type:'response.output_text.delta',delta:weekly?'模拟总结 · 目录调整完成，换行复测通过。':'收到 '+input.length+' 条消息'})+
    '\n\ndata: {"type":"response.completed","response":{"status":"completed","usage":{"input_tokens":11,"output_tokens":20,"total_tokens":31}}}\n\n')
}
await import('./server.mjs')
