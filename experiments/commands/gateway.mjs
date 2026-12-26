import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
import {fileURLToPath} from 'node:url'

const execute = promisify(execFile)
export async function lookup(destination) {
  const script = fileURLToPath(new URL('lookup.py', import.meta.url))
  const {stdout} = await execute('python3', [script, destination], {
    timeout: 16000, maxBuffer: 16384,
    env: {PATH:process.env.PATH, PYTHONDONTWRITEBYTECODE:'1'}
  })
  return JSON.parse(stdout)
}

// Provider interface: replace this deterministic planner only after approval.
export function localPlan(command) {
  if (/^(?:查询|查一下|查查|搜索).*老君山/.test(command)) {
    return {tool:'catalog.lookup', destination:'老君山'}
  }
  return {tool:'draft'}
}

export function gateway(run, plan = localPlan, read = lookup) {
  return async (actor, input) => {
    if (input?.action !== 'draft') return run(actor,input)
    if (!actor?.id || !actor.apps.length) throw Error('未登录')
    if (typeof input.command !== 'string' || input.command.length > 4000) throw Error('无效指令')
    const intent = await plan(input.command.trim())
    if (intent.tool === 'draft') return run(actor,input)
    if (intent.tool !== 'catalog.lookup' || intent.destination !== '老君山' ||
        !actor.apps.includes('travel') || !actor.tools?.includes(intent.tool)) {
      throw Object.assign(Error('工具未授权'),{status:403})
    }
    try {
      const text = await read(intent.destination)
      if (typeof text !== 'string' || !text.trim() || text.length>2000) throw Error()
      return {state:'answer',text,source:'旅行示例库 / MCP · lookup'}
    } catch {
      throw Object.assign(Error('本地 MCP 不可用，请检查 Python 依赖或稍后重试'),{status:503})
    }
  }
}
