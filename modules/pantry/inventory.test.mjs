import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import vm from 'node:vm'

// 使用归档中的原函数，隔离浏览器界面和个人数据。
const html = readFileSync(new URL('./Pantry-V4.html', import.meta.url), 'utf8')
const functions = ['num','amount','convert','status','pantryRequirements','mealLines','aggregate'].map(name => {
  const line = html.split('\n').find(x => x.startsWith('function '+name+'('))
  assert.ok(line, '找不到函数 '+name)
  if(line.endsWith('{'))return html.slice(html.indexOf(line),html.indexOf('\n}',html.indexOf(line))+2)
  return line
})
const app = {meals:[0,1].map(id=>({id,people:2})),pantry:{}}
const recipes = [2,3].map(q=>({items:[['鸡蛋',q,'个']],spices:[['生抽',10,'毫升']]}))
const run = vm.runInNewContext(functions.join('\n')+'\naggregate',{app,recipes})
const owned = (qty,unit)=>({owned:true,qty,unit})
assert.equal(run()[0].short,5)
app.pantry.鸡蛋 = owned(4,'个')
assert.equal(run()[0].short,1)
app.pantry.生抽 = owned(0.015,'升')
assert.equal(run()[1].short,5)
app.pantry.生抽 = owned(1,'瓶')
assert.equal(run()[1].kind,'unknown')
app.pantry.生抽 = owned(null,'毫升')
assert.equal(run()[1].short,null)
app.pantry.鸡蛋 = owned(5,'个')
assert.equal(run()[0].kind,'ready')
app.meals[0].people=4
assert.equal(run()[0].short,2)

app.meals[0].people=2
recipes[0].items=[['猪肉',0.3,'千克']]
recipes[1].items=[['猪肉',250,'克']]
app.pantry.猪肉=owned(1,'斤')
const snapshot=JSON.stringify(app)
assert.equal(run().length,2)
assert.equal(run()[0].short,50)
assert.equal(run()[0].q,550)
assert.equal(run()[0].unit,'克')
assert.equal(JSON.stringify(app),snapshot)
recipes[0].spices=[['生抽',0.02,'升']]
app.pantry.生抽=owned(25,'毫升')
assert.equal(run()[1].short,5)
recipes[1].items=[['猪肉',1,'袋']]
assert.equal(run()[2].kind,'unknown')
assert.equal(run()[0].short,0)
app.pantry.猪肉=owned('无效','斤')
assert.equal(run()[0].kind,'unknown')
recipes[0].items=[['猪肉',-1,'斤']]
assert.throws(run,/核对/)
console.log('17 inventory assertions passed')
