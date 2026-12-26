import { DatabaseSync } from 'node:sqlite'
import { randomUUID } from 'node:crypto'
import { registry } from './adapters.mjs'

function check(ok, status, message) {
  if (!ok) throw Object.assign(new Error(message), { status })
}

function valid(value, limit) {
  return typeof value === 'string' && value.trim() && value.length <= limit
}

export function createService(apps = registry, clock = Date.now) {
  const db = new DatabaseSync(':memory:')
  db.exec(`CREATE TABLE drafts (
    id TEXT PRIMARY KEY, owner TEXT, app TEXT, title TEXT, body TEXT,
    revision INTEGER, token TEXT, expires INTEGER, state TEXT);
    CREATE TABLE records (
    id TEXT PRIMARY KEY, owner TEXT, app TEXT, title TEXT, body TEXT,
    draft TEXT UNIQUE, request TEXT, revision INTEGER, UNIQUE(owner, app, request));`)

  function execute(actor, input, enrich) {
    check(actor?.id, 401, '请先登录')
    check(input && typeof input === 'object', 422, '请求格式错误')
    const { action, id, revision, token, request, title, body } = input
    const owner = actor.id
    const allowed = name => Object.hasOwn(apps, name) && actor.apps.includes(name)
    const describe = row => ({ ...row, destination: apps[row.app].destination })
    if (action === 'list') {
      return db.prepare('SELECT id,app,title,body FROM records WHERE owner=? ORDER BY rowid DESC')
        .all(owner).filter(row => allowed(row.app)).map(describe)
    }
    if (action === 'draft') {
      check(valid(input.command, 4000), 422, '请输入指令，最长 4000 字')
      for (const [name, adapter] of Object.entries(apps)) {
        const match = input.command.trim().match(adapter.match)
        if (!match) continue
        check(allowed(name), 403, '无应用权限')
        const data = adapter.build(match[1])
        if (enrich) data.body = enrich(name,data.body,data.title)
        check(valid(data.title, 100) && valid(data.body, 8000), 422, '标题或正文无效')
        const key = randomUUID()
        db.prepare("INSERT INTO drafts VALUES(?,?,?,?,?,1,?,?,'preview')")
          .run(key, owner, name, data.title, data.body, randomUUID(), clock()+600000)
        return execute(actor, { action: 'read', id: key })
      }
      check(false, 422, '目前支持“笔记：内容”和“生成老君山攻略”')
    }
    check(valid(id, 64), 422, '缺少草稿编号')
    const d = db.prepare('SELECT * FROM drafts WHERE id=? AND owner=?').get(id, owner)
    check(d && allowed(d.app), 403, '无法访问此草稿')
    const saved = () => db.prepare('SELECT id,app,title,body FROM records WHERE draft=? AND owner=?').get(id,owner)
    if (action === 'status') return { state:d.state, record:saved() }
    if (action === 'read' && d.state === 'preview') return describe(d)
    if (action === 'commit') {
      check(valid(request, 80) && input.confirm === true, 422, '需要确认和请求编号')
      const prior = db.prepare('SELECT draft,revision FROM records WHERE owner=? AND app=? AND request=?')
        .get(owner,d.app,request)
      if (prior) {
        check(prior.draft === id && prior.revision === revision && d.token === token,409,'请求编号冲突')
        return describe(saved())
      }
    }
    check(d.state === 'preview' && revision === d.revision && token === d.token,409,'草稿已变化，请重新查看')
    if (action === 'cancel') {
      db.prepare("UPDATE drafts SET state='cancelled' WHERE id=?").run(id)
      return { state:'cancelled' }
    }
    if (action === 'revise') {
      check(valid(title,100) && valid(body,8000),422,'请检查标题和正文')
      db.prepare('UPDATE drafts SET title=?,body=?,revision=revision+1,token=?,expires=? WHERE id=?')
        .run(title,body,randomUUID(),clock()+600000,id)
      return execute(actor,{action:'read',id})
    }
    check(action === 'commit',422,'未知操作')
    check(clock()<d.expires,409,'预览已过期，请重新预览')
    db.exec('BEGIN IMMEDIATE')
    try {
      db.prepare('INSERT INTO records VALUES(?,?,?,?,?,?,?,?)')
        .run(randomUUID(),owner,d.app,d.title,d.body,id,request,revision)
      db.prepare("UPDATE drafts SET state='saved' WHERE id=?").run(id)
      db.exec('COMMIT')
    } catch (error) {
      db.exec('ROLLBACK')
      throw error
    }
    return describe(saved())
  }
  return execute
}
