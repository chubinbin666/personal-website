// Embedded by integrate.mjs after the workbench authentication and origin checks.
async function kitchenInventory(db,owner,x){
  const read=()=>db.prepare('SELECT revision,payload,last_op FROM kitchen_inventory WHERE owner=?').bind(owner).first()
  if(x.action==='pantryRead'){
    await db.prepare("INSERT OR IGNORE INTO kitchen_inventory(owner,revision,payload) VALUES(?,?,'null')").bind(owner,crypto.randomUUID()).run()
    const row=await read()
    return json({revision:row.revision,stock:JSON.parse(row.payload)})
  }
  const stock=x.stock
  check(stock&&typeof stock==='object'&&!Array.isArray(stock)&&Object.keys(stock).length<=300,'库存格式错误')
  const clean=Object.create(null)
  for(const [name,p] of Object.entries(stock)){
    check(name.trim()&&name.length<=50&&!Object.hasOwn(Object.prototype,name)&&name!=='prototype'&&
      !/[<>&"'\x00-\x1f]/.test(name)&&p?.name===name&&typeof p.owned==='boolean'&&
      ['food','spice'].includes(p.category)&&['个','根','颗','瓣','克','千克','斤','毫升','升','袋','瓶','把','块'].includes(p.unit)&&
      (p.qty===null||Number.isFinite(p.qty)&&p.qty>=0&&p.qty<=100000),'请检查名称、数量和单位')
    clean[name]={name,category:p.category,owned:p.owned,qty:p.owned?p.qty:null,unit:p.unit}
  }
  const payload=JSON.stringify(clean)
  check([x.op,x.revision].every(v=>typeof v==='string'&&/^[a-f0-9-]{36}$/.test(v)),'请求编号错误')
  const next=crypto.randomUUID()
  const result=await db.prepare('UPDATE kitchen_inventory SET payload=?,revision=?,last_op=? WHERE owner=? AND revision=? AND (last_op IS NULL OR last_op<>?)')
    .bind(payload,next,x.op,owner,x.revision,x.op).run()
  if(result.meta.changes===1)return json({revision:next})
  const row=await read()
  check(row&&row.last_op===x.op&&row.payload===payload,'库存已变化，请刷新后重新核对',409)
  return json({revision:row.revision})
}
