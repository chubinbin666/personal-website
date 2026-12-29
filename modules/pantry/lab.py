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
  t.evaluate("app.pantry.鸡蛋={owned:true,qty:2,unit:'个'}")
  t.get_by_role('button',name='用工作台模型配餐').click()
  assert not sent
  t.click('text=确认本次发送')
  t.wait_for_selector('text=还差 1个')
  assert len(sent)==1 and sent[0]['version']=='Asecond'
  t.get_by_role('button',name='用工作台模型配餐').click()
  who='B'
  t.click('text=确认本次发送')
  t.wait_for_url('http://localhost/')
  assert len(sent)==1
  t.goto('http://localhost/pantry.html')
  assert not t.evaluate('app.pantry.鸡蛋.owned')
  print(width,'OK')
  t.close()
