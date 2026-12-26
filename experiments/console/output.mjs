export async function* readAnswer(request,signal){
  const r=await fetch('/commands',{method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({...request,action:'stream'}),signal})
  if(!r.ok)throw Error((await r.json()).error||'请求失败')
  let tail=''
  for await(const chunk of r.body.pipeThrough(new TextDecoderStream())){
    const lines=(tail+chunk).split('\n')
    tail=lines.pop()
    for(const line of lines){
      const part=JSON.parse(line)
      if(part.error)throw Error(part.error)
      yield part
      if(part.done)return
    }
  }
  throw Error('连接提前断开')
}
export async function* sample(signal){
  const answer='**离线演示**\n\n这是一次模拟流式回答。你可以中途停止，或切换到其他对话。\n\n```js\nconst mode = "demo"\nconsole.log(mode)\n```'
  for(const delta of answer.match(/[\s\S]{1,3}/g)){
    await new Promise(resolve=>setTimeout(resolve,65))
    signal.throwIfAborted()
    yield {delta}
  }
  yield {done:true}
}
export function format(text,escape){
  return text.split('```').map((s,i)=>i%2?
    '<pre><code>'+escape(s.replace(/^\w*\n/,'')).replace(/\b(const|let|function|return|import|def|class|if|else|from)\b/g,'<b>$1</b>')+'</code></pre>':
    escape(s).replace(/^#{1,4} (.+)$/gm,'<strong>$1</strong>').replace(/\*\*([^*\n]+)\*\*/g,'<strong>$1</strong>').replace(/`([^`\n]+)`/g,'<code>$1</code>')).join('')
}
