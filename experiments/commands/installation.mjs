// The host approves releases independently of manifests supplied by an app.
export function release(origin, version) {
  return {schemaVersion:1,id:'cbb-travel',name:'旅行',version,
    entry:origin+'/travel/'+version+'/',display:'embedded',fallback:'external',capabilities:[]}
}

export function install(current, candidate, origin) {
  if (!['1.0.0','1.1.0'].includes(candidate?.version)) throw Error('未登记版本')
  const trusted = release(origin,candidate.version)
  if (Object.keys(candidate).length !== Object.keys(trusted).length ||
      !Object.entries(trusted).every(([k,v])=>JSON.stringify(candidate[k])===JSON.stringify(v))) {
    throw Error('来源、清单或权限不匹配')
  }
  if (current?.version === trusted.version) throw Error('该版本已安装')
  return trusted
}
