// Lab-only transport. Only a locally configured loopback fixture is allowed.
// No URL, authorization or model ID is taken from the browser or a skill.
export function httpPlanner(port, timeout=3000) {
  if(!Number.isInteger(port)||port<1||port>65535)throw Error('invalid fixture port')
  return async (command,skill)=>{
    try {
      const response=await fetch('http://127.0.0.1:'+port+'/plan',{
        method:'POST',redirect:'error',signal:AbortSignal.timeout(timeout),
        headers:{'Content-Type':'application/json'},
        body:JSON.stringify({command,skill})
      })
      if(!response.ok)throw Error()
      const intent=await response.json()
      const keys=Object.keys(intent).sort().join()
      if(keys==='tool' && intent.tool==='draft')return intent
      if(keys==='destination,tool' && intent.tool==='catalog.lookup' &&
        intent.destination==='老君山')return intent
      throw Error()
    }catch{
      throw Object.assign(Error('规划服务异常，未执行操作'),{status:502})
    }
  }
}
