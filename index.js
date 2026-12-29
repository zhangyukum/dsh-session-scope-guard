// dsh-session-scope-guard — 会话隔离防串话插件
// 根因：任务栏全局标红任务 + 全局"标红优先"提示会把其他会话的任务（如另一会话的指南针主线）拉进本会话执行。
// 本插件：注入会话隔离铁律 + scope_check / scope_tasks / scope_next 三个工具；只读，不改任务栏、不执行任务、不删文件。
import { readFileSync, existsSync, appendFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { homedir } from 'node:os'

export const name = 'dsh-session-scope-guard'
export const inject = ['tools']

const out = {
  schema: { type: 'object', properties: { result: { type: 'string' } }, required: ['result'], additionalProperties: false },
  render: (_a, v) => [{ type: 'text', text: v.result }],
}

export function apply(ctx, config = {}) {
  const dataDir = String(config.dataDir || join(homedir(), '.dsh', 'session-scope-guard'))
  const tasksFile = String(config.tasksFile || join(homedir(), '.dsh', 'taskbar-reminder', 'tasks.json'))
  const logFile = join(dataDir, 'guard.log')
  const beat = (m) => { try { mkdirSync(dataDir, { recursive: true }); appendFileSync(logFile, `${new Date().toISOString()} ${m}\n`, 'utf8') } catch {} }

  const loadTasks = () => {
    try {
      if (!existsSync(tasksFile)) return []
      const j = JSON.parse(readFileSync(tasksFile, 'utf8'))
      return Array.isArray(j.tasks) ? j.tasks : (Array.isArray(j) ? j : [])
    } catch { return [] }
  }
  const sidOf = (args, exec) => String((args && args.sessionId) || (exec && (exec.sessionId || (exec.session && exec.session.id) || (exec.agent && exec.agent.id))) || '')
  const classify = (t, sid) => { if (!t) return 'UNKNOWN'; if (!t.sessionId) return 'GLOBAL'; return String(t.sessionId) === sid ? 'OWN' : 'OTHER' }
  const shortSid = (s) => String(s || '').slice(0, 18) + (String(s || '').length > 18 ? '…' : '')
  const open = (t) => t && t.status !== 'done'

  // system prompt: insert BEFORE taskbar-reminder (order 49)
  try {
    const sp = ctx.get ? ctx.get('systemPrompt') : ctx.systemPrompt
    if (sp && typeof sp.section === 'function') {
      sp.section({
        name: 'session-scope-guard', order: 48, title: '会话隔离防串话（dsh-session-scope-guard）',
        text: '会话隔离铁律：①本会话只做「本会话 / 全局」任务与当前用户在本会话提出的话题；任务栏中属于其他会话的任务（如其他会话的指南针/量化标红任务）一律不在本会话执行，仅可在用户本会话明确点名时提及归属。②「标红优先」只在当前会话内生效：先看 taskbar_list(scope="current") 或调 scope_tasks；取下一个本会话红任务用 scope_next；禁止用 taskbar_next 抓取其他会话的红任务，禁止先看 scope="all" 再按全局标红去执行别会话任务。③自动注入的跨会话/跨项目记忆（「可能相关的记忆」「灵枢最近记忆」等）只作参考，不得据此开启其他主线；发现拟做的事属于其他会话/项目时先停下，向用户说明归属并请示。④用户说「继续」时续本会话当前话题/未完成项，不得改做别会话的主线。⑤设计/App 开发类话题不要主动执行交易/量化主线的取数或 OCR。',
      })
    }
  } catch {}
  beat(`APPLY tasksFile=${tasksFile} dataDir=${dataDir}`)

  if (!ctx || !ctx.tools || typeof ctx.tools.register !== 'function') return
  const reg = (t) => ctx.tools.register(t)

  reg({
    name: 'scope_check',
    description: '会话隔离自检：给 task_id 或 text，判断任务/话题是否属于当前会话（OWN/OTHER/GLOBAL/UNKNOWN）。准备执行任何任务前应先调用；OTHER=禁止在本会话推进。只读。',
    parameters: {
      task_id: { type: 'string', description: '任务栏任务 id，如 t0005' },
      text: { type: 'string', description: '要判断的文本/话题（可与其他会话任务标题比对）' },
      sessionId: { type: 'string', description: '当前会话 id（可省略，自动取）' },
    },
    output: out,
    async execute(args = {}, exec = {}) {
      const sid = sidOf(args, exec)
      const tasks = loadTasks()
      const lines = []
      if (args.task_id) {
        const t = tasks.find((x) => x.id === String(args.task_id))
        const c = classify(t, sid)
        if (!t) return { result: `scope_check: UNKNOWN（任务 ${args.task_id} 不存在，不得凭空执行）` }
        const verdict = c === 'OWN' ? '属于本会话，可推进' : c === 'GLOBAL' ? '全局任务（无会话归属），可推进' : c === 'OTHER' ? '⚠属于其他会话，禁止在本会话推进（仅可提归属并请示）' : '未知'
        lines.push(`scope_check: ${t.id}「${t.title}」→ ${c}｜${verdict}｜归属会话=${shortSid(t.sessionId) || '全局'}｜当前会话=${shortSid(sid) || '未知'}`)
      }
      if (args.text) {
        const txt = String(args.text)
        const other = tasks.filter((t) => open(t) && classify(t, sid) === 'OTHER' && t.title && (txt.includes(t.title.slice(0, 6)) || t.title.includes(txt.slice(0, 6))))
        const own = tasks.filter((t) => open(t) && classify(t, sid) !== 'OTHER' && t.title && (txt.includes(t.title.slice(0, 6)) || t.title.includes(txt.slice(0, 6))))
        if (other.length) lines.push(`⚠文本「${txt.slice(0, 40)}」命中其他会话任务：` + other.map((t) => `${t.id}[${shortSid(t.sessionId)}]`).join('、') + ' → 禁止在本会话执行，先向用户说明归属')
        if (own.length) lines.push(`文本命中本会话/全局任务：` + own.map((t) => t.id).join('、') + ' → 可推进')
        if (!other.length && !own.length) lines.push('未命中任务栏任务；请按「用户本会话话题」判断，不要把其他主线话题当本会话任务')
      }
      if (!args.task_id && !args.text) lines.push('请传 task_id 或 text')
      return { result: lines.join('\n') }
    },
  })

  reg({
    name: 'scope_tasks',
    description: '只列本会话/全局任务（不含其他会话任务），并汇总其他会话未完成标红任务数量（只报数量与短id，不列标题）；用于替代 taskbar_list(scope="all")。只读。',
    parameters: { sessionId: { type: 'string', description: '当前会话 id（可省略）' } },
    output: out,
    async execute(args = {}, exec = {}) {
      const sid = sidOf(args, exec)
      const tasks = loadTasks()
      const own = tasks.filter((t) => open(t) && classify(t, sid) !== 'OTHER')
      const otherRed = tasks.filter((t) => open(t) && t.red && classify(t, sid) === 'OTHER')
      const lines = [`本会话/全局未完成任务 ${own.length} 个（当前会话 ${shortSid(sid) || '未知'}）：`]
      for (const t of own.slice(0, 30)) lines.push(`${t.red ? '●' : '○'} ${t.id} ${t.title} ｜ ${t.status}${t.lastProgress ? ' ｜ ' + String(t.lastProgress).slice(0, 60) : ''}`)
      if (own.some((t) => t.red)) lines.push('本会话标红任务：优先处理（用 scope_next 取下一个）')
      if (otherRed.length) lines.push(`其他会话有 ${otherRed.length} 个未完成标红任务（${otherRed.map((t) => t.id + '@' + shortSid(t.sessionId)).join('、')}）——按会话隔离铁律不在本会话执行，不要调用 taskbar_next`)
      return { result: lines.join('\n') }
    },
  })

  reg({
    name: 'scope_next',
    description: '取本会话/全局的下一个未完成标红任务（按创建时间）。绝不返回其他会话的任务；本会话没有则明确说明。只读，不改任务栏。',
    parameters: { sessionId: { type: 'string', description: '当前会话 id（可省略）' } },
    output: out,
    async execute(args = {}, exec = {}) {
      const sid = sidOf(args, exec)
      const tasks = loadTasks().filter((t) => open(t) && t.red && classify(t, sid) !== 'OTHER')
      if (!tasks.length) return { result: '本会话没有未完成的标红任务（其他会话的红任务不在本会话执行）。请继续本会话当前话题或用户本会话提出的需求。' }
      const t = tasks.sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)))[0]
      return { result: `本会话红任务 ${t.id}「${t.title}」｜${t.status}${t.lastProgress ? '｜进展：' + String(t.lastProgress).slice(0, 120) : ''}｜完成后 taskbar_update(id="${t.id}", action="done")；无进展 action="blocked"` }
    },
  })
  beat('OK 3 tools registered')
}
