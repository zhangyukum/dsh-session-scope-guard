# dsh-session-scope-guard — 会话隔离防串话插件

## 解决什么问题
多对话并行时，一个对话的任务栏红任务属于另一个对话，若提示词与工具未按会话过滤，本对话在「继续」时可能把别对话的主线任务拉进来执行（串话）。本插件把「标红优先」严格限定在当前会话内，并提供三个只读的按会话过滤工具。

## 能力
- **系统提示（order 48，排在 taskbar-reminder 49 之前）**：明确「标红优先只在当前会话内生效」；其他会话任务一律不在本会话执行；自动注入的跨项目记忆只作参考、不得据此开启其他主线；用户说「继续」续本会话当前话题。
- **`scope_check`**（只读）：按 `task_id` 或 `text` 判断 OWN / GLOBAL / OTHER / UNKNOWN；OTHER=禁止在本会话推进。
- **`scope_tasks`**（只读）：只列本会话/全局任务（不显示其他会话任务标题），并汇总其他会话红任务数量与短 id。
- **`scope_next`**（只读）：只返回本会话/全局的下一个标红任务；本会话没有就明确说明，绝不返回其他会话任务。

## 安装

```bash
dsh plugin --profile <你的profile> add dsh-session-scope-guard
```
或在 DSH 插件页搜索 `dsh-session-scope-guard`。

配置（`cordis.patch.yml`）默认 `tasksFile=~/.dsh/taskbar-reminder/tasks.json`、`dataDir=~/.dsh/session-scope-guard`；**不改任务栏数据、不删文件**。

## 验证
`node --check index.js` + `node smoke_test.mjs`（mock ctx + 临时 tasks.json）：预期全 PASS。另可对真实 `%USERPROFILE%\.dsh\taskbar-reminder\tasks.json` 配 `tasksFile` 自测。

## 边界
- 本插件只读任务栏，不修改 `dsh-taskbar-reminder`；任务栏的会话过滤由 taskbar-reminder 自身（v1.0.1+）提供，二者配合使用效果最佳。
- 不处理记忆库内容，仅靠系统提示约束「自动注入记忆只作参考」。

## 升级

- 语义化版本；GitHub Release 与 npm 同步发布；升级前备份 `~/.dsh/session-scope-guard/`，升级后复跑 `node --check index.js` 与 `node smoke_test.mjs`。
