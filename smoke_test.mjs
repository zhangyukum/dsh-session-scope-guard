// smoke_test.mjs — 会话隔离防串话插件冒烟（mock ctx + 临时 tasks.json）
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { apply, name } from './index.js'

const dir = mkdtempSync(join(tmpdir(), 'scope-guard-'))
const tasksFile = join(dir, 'tasks.json')
writeFileSync(tasksFile, JSON.stringify({ tasks: [
  { id: 't0005', title: '接手指南针拟人操作', status: 'open', red: true, sessionId: 'sess-other-5c7f697b' },
  { id: 't0006', title: '永续拟人操作：指南针和益盟', status: 'open', red: true, sessionId: 'sess-other-5c7f697b' },
  { id: 't0018', title: '脑轻松：一键生成多平台App', status: 'open', red: true, sessionId: 'sess-own-cf48293d' },
  { id: 't0099', title: '全局任务示例', status: 'open', red: false, sessionId: null },
] }, null, 2), 'utf8')
const tools = {}
let promptText = ''
const ctx = { tools: { register: (t) => { tools[t.name] = t } }, get: (k) => k === 'systemPrompt' ? { section: (s) => { promptText = s.text } } : null }
apply(ctx, { dataDir: dir, tasksFile })
const exec = { sessionId: 'sess-own-cf48293d' }
let pass = 0, fail = 0
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL:', m) } }

ok(name === 'dsh-session-scope-guard', 'name')
ok(Object.keys(tools).length === 3, '3 tools registered: ' + Object.keys(tools).join(','))
ok(/会话隔离铁律/.test(promptText) && /禁止用 taskbar_next 抓取其他会话/.test(promptText), 'prompt has isolation rule')

let r = await tools.scope_check.execute({ task_id: 't0005' }, exec)
ok(/→ OTHER/.test(r.result) && /禁止在本会话推进/.test(r.result), 'other task -> OTHER: ' + r.result)
r = await tools.scope_check.execute({ task_id: 't0018' }, exec)
ok(/→ OWN/.test(r.result) && /属于本会话/.test(r.result), 'own task -> OWN')
r = await tools.scope_check.execute({ task_id: 't0099' }, exec)
ok(/→ GLOBAL/.test(r.result), 'global task -> GLOBAL')
r = await tools.scope_check.execute({ task_id: 't9999' }, exec)
ok(/UNKNOWN/.test(r.result), 'unknown task')
r = await tools.scope_check.execute({ text: '继续做 接手指南针拟人操作 的OCR' }, exec)
ok(/命中其他会话任务/.test(r.result) && /禁止在本会话执行/.test(r.result), 'text matches other session task')

r = await tools.scope_tasks.execute({}, exec)
ok(r.result.includes('脑轻松：一键生成多平台App') && r.result.includes('全局任务示例'), 'scope_tasks lists own/global')
ok(!r.result.includes('接手指南针拟人操作') && !r.result.includes('永续拟人操作'), 'scope_tasks hides other titles')
ok(r.result.includes('其他会话有 2 个未完成标红任务'), 'scope_tasks summarizes other red count')

r = await tools.scope_next.execute({}, exec)
ok(r.result.includes('t0018') && r.result.includes('脑轻松'), 'scope_next returns own red task')
// 无本会话红任务时不得抓其他会话
writeFileSync(tasksFile, JSON.stringify({ tasks: [
  { id: 't0005', title: '接手指南针拟人操作', status: 'open', red: true, sessionId: 'sess-other-5c7f697b' },
] }), 'utf8')
r = await tools.scope_next.execute({}, exec)
ok(/本会话没有未完成的标红任务/.test(r.result) && !r.result.includes('t0005'), 'scope_next never returns other session task')

console.log(`SMOKE ${fail ? 'FAIL' : 'PASS'} pass=${pass} fail=${fail}`)
try { rmSync(dir, { recursive: true, force: true }) } catch {}
process.exit(fail ? 1 : 0)
