from pathlib import Path
from playwright.sync_api import sync_playwright
import json,sys
root=Path(sys.argv[1])/'client'
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=sys.argv[2],args=['--no-sandbox'])
 for width in [390,1280]:
  who='A'
  sent=[]
  def route(r):
   path=r.request.url.split('?')[0].split('http://localhost/')[-1]
   if path=='commands':
    x=r.request.post_data_json
    if x['action'] in ['pantryRead','pantryWrite']:
     response=t.request.post('http://127.0.0.1:18891',data=x,headers={'x-test-owner':who+str(width)})
     return r.fulfill(status=response.status,json=response.json())
    if x['action']=='modelList':
     return r.fulfill(json={'vault':{'profiles':[{'id':i,'version':who+i} for i in ['first','second']],'cap':5,'daily':1},'models':['first','second']})
    if x['action']=='stream':
     sent.append(x)
     dish={'name':'炒鸡蛋','lines':[dict(name='鸡蛋',unit='个',q=3,k=0)],'steps':['打蛋']}
     return r.fulfill(body=json.dumps({'delta':json.dumps({'dishes':[dish]})})+'\n{"done":true}\n')
    return r.fulfill(json={})
   f=root/(path or 'index.html')
   if not f.is_file() or not f.resolve().is_relative_to(root.resolve()):return r.abort()
   r.fulfill(path=f,content_type='application/javascript' if path.endswith('mjs') else 'text/css' if path.endswith('css') else 'text/html')
  t=b.new_page(viewport={'width':width,'height':850})
  t.set_default_timeout(3000)
  t.on('pageerror',lambda e:print('error',e))
  t.route('**/*',route)
  t.goto('http://localhost/')
  t.locator('.pantry-entry:visible').first.wait_for();t.wait_for_timeout(450)
  if t.locator("#chat").is_visible():t.locator(".meal-link").click()
  else:t.locator('.pantry-entry').click()
  t.wait_for_url('**/pantry.html')
  t.select_option('#profile','second')
  def ready():
   t.wait_for_function("!document.querySelector('main').inert")
  def move(label,qty):
   t.get_by_role('button',name=label,exact=True).click()
   t.select_option('[name=item]','鸡蛋')
   t.fill('[name=quantity]',str(qty))
   t.click('[name=apply]')
   ready()
  ready()
  move('采购入库',2)
  t.reload()
  ready()
  assert t.evaluate('app.pantry.鸡蛋.qty')==2
  t.select_option('#profile','second')
  t.get_by_role('button',name='用工作台模型配餐').click()
  assert not sent
  t.click('text=确认本次发送')
  t.wait_for_selector('text=还差 1个')
  assert len(sent)==1 and sent[0]['version']=='Asecond'
  stale=b.new_page()
  stale.route('**/*',route)
  stale.goto('http://localhost/pantry.html')
  stale.wait_for_function("!document.querySelector('main').inert")
  move('采购入库',6)
  stale.click('[data-move=buy]')
  stale.select_option('[name=item]','鸡蛋')
  stale.fill('[name=quantity]','4')
  stale.click('[name=apply]')
  stale.wait_for_function("document.querySelector('#sync').textContent.includes('库存已变化')",timeout=3000)
  stale.reload()
  stale.wait_for_function("!document.querySelector('main').inert")
  assert stale.evaluate('app.pantry.鸡蛋.qty')==8
  stale.close()
  assert t.evaluate('app.pantry.鸡蛋.qty')==8
  move('烹饪扣减',3)
  t.reload()
  ready()
  assert t.evaluate('app.pantry.鸡蛋.qty')==5
  move('烹饪扣减',6)
  assert t.evaluate('app.pantry.鸡蛋.qty')==5
  t.keyboard.press('Escape')
  t.get_by_role('button',name='用工作台模型配餐').click()
  who='B'
  t.click('text=确认本次发送')
  t.wait_for_url('http://localhost/')
  assert len(sent)==1
  t.goto('http://localhost/pantry.html')
  ready()
  assert not t.evaluate('app.pantry.鸡蛋.owned')
  print(width,'OK')
  t.close()
