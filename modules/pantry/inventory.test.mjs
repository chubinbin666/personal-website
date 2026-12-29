import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import vm from 'node:vm'

// 使用归档中的原函数，隔离浏览器界面和个人数据。
const html = readFileSync(new URL('./Pantry-V4.html', import.meta.url), 'utf8')
const functions = ['num','amount','convert','status','aggregate'].map(name => {
  const line = html.split('\n').find(x => x.startsWith('function '+name+'('))
  assert.ok(line, '找不到函数 '+name)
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
console.log('7 inventory assertions passed')
