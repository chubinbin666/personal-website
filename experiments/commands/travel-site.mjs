// Separate HTTP listener. Can also run independently with node travel-site.mjs.
import { createServer } from 'node:http'
import { pathToFileURL } from 'node:url'

export function startTravel(parent,port=0) {
  return createServer((req,res)=>{
    const match = /^\/travel\/(1\.[01]\.0)\/$/.exec(req.url)
    if (!match || req.method!=='GET') return res.writeHead(404).end()
    res.writeHead(200,{'Content-Type':'text/html; charset=utf-8',
      'Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; frame-ancestors "+parent})
    res.end(`<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1">
      <style>body{font:16px/1.65 system-ui;color:#18483c;background:#eff7f1;padding:18px}h2{margin:6px 0}</style>
      <small>河南 / 洛阳　·　独立旅行站 ${match[1]}</small>
      <h2>老君山</h2>路线示意，不能导航
      <p>中天门 → 十里画屏 → 金顶道观群</p>
      ${match[1]==='1.1.0'?'<details open><summary>行前清单</summary>确认索道运营公告及返程安排。</details>':''}`)
  }).listen(port,'127.0.0.1')
}
if (pathToFileURL(process.argv[1]).href===import.meta.url) {
  startTravel('http://127.0.0.1:8789',8790)
}
