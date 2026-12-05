# DSH Ethos

**DeepSeek Harness 的多智能体编排层：角色、关卡、证据。**

DSH Ethos 把 oh-my-claudecode 的核心工作流协议迁移到 DSH 原生能力上：`plan → execute → review → verify` 四件套、autopilot、ralph、ralplan、deep-interview、team，以及一套角色边界清晰的 subagent preset。

它不模拟 Claude Code 的 Stop hook、MCP 工具桥、tmux worker 或 statusline。目标、计划、团队、持久循环分别由 DSH 的 goal、plan mode、agentTeams、ralph 原生承接。

## 为什么是 DSH Ethos

| 差异点 | 做法 |
|---|---|
| 角色不是一句话 | 5 个 subagent preset 用工具组合强制只读/可写边界 |
| 完成不是自称 | `/ethos-verify` 要求命令、退出码、证据文件；无 artifact 不算 PASS |
| 状态可审计 | `.ethos/` 下的 plans、handoffs、verification、memory、wiki |
| 不以数量竞争 | 22 个精选技能，控制技能目录的上下文预算 |
| 零构建安装 | 纯 JS、无依赖、无 `prepare`，GitHub 直装不需要 `allowBuilds` |
| 原生映射 | goal / plan / team / ralph / subagent / workflow，不模拟 Claude 外壳 |

## 安装

要求：DeepSeek Harness `0.2.2-rc.5` 或同一 minor 系列，`pnpm` 在 `PATH` 中。

```sh
dsh plugin --profile web add github:debug-zhang/dsh-ethos
```

本地开发目录：

```sh
dsh plugin --profile web add /absolute/path/to/dsh-ethos
```

也可以从 Web UI 的 **Plugins → Add plugin** 选择克隆目录。安装后重启 profile（或让 HMR 完成重组）。

卸载：

```sh
dsh plugin --profile web remove dsh-ethos
```

## 第一次使用

1. 新建会话，在 preset 选择器中选择 **DSH Ethos**。
2. 输入 `/ethos` 查看状态与命令。
3. 输入 `/ethos-setup` 创建项目 `.ethos/` 工作区。
4. 选择一条工作流：
   - `/ethos-plan <任务>`：进入 plan mode，先计划后写代码。
   - `/ethos-execute <任务>`：执行已批准的任务。
   - `/ethos-verify`：用证据矩阵证明改动有效。
   - `/ethos-autopilot <想法>`：从想法到验证的自主流程，带持久 goal。
   - `/ethos-ralph <任务>`：PRD + fresh-agent 轮次的持久循环。
   - `/ethos-team <任务>`：共享任务板上的团队流水线。

也可以直接用自然语言触发，例如“用 autopilot 做一个 REST API”“ralplan 一下这个迁移”“team 修掉所有类型错误”。技能描述里带有触发词。

## 命令

| 命令 | 作用 |
|---|---|
| `/ethos` | 模式、goal、plan、team、产物路径 |
| `/ethos-setup` | 创建 `.ethos/` 与本地 `.gitignore` |
| `/ethos-doctor` | 检查 presets、技能、命令、状态目录、git、可选 `gh` |
| `/ethos-plan` | 进入 plan mode + 运行 `ethos-plan` |
| `/ethos-execute` | 运行 `ethos-execute` |
| `/ethos-review` | 独立双轴评审 |
| `/ethos-verify` | 证据矩阵 |
| `/ethos-autopilot` | 六阶段自主流程 + durable goal |
| `/ethos-ralph` | PRD + 原生 ralph 循环 |
| `/ethos-ralplan` | planner → architect → critic 共识 |
| `/ethos-interview` | Socratic 深访 + 歧义门禁 |
| `/ethos-team` | 开启 Team + 阶段流水线 |
| `/ethos-remember` | 写入 durable memory / wiki |
| `/ethos-cancel` | 清理 goal、plan、team、状态 |

## 22 个技能

**核心工作流**：`ethos-plan`、`ethos-execute`、`ethos-review`、`ethos-verify`、`ethos-autopilot`、`ethos-ralph`、`ethos-ralplan`、`ethos-deep-interview`、`ethos-team`、`ethos-cancel`。

**记忆与上下文**：`ethos-remember`、`ethos-recall`、`ethos-wiki`。

**工程纪律**：`ethos-debug`、`ethos-research`、`ethos-tdd`、`ethos-sdd`、`ethos-init`、`ethos-slop-cleaner`、`ethos-pr`、`ethos-skillify`。

**角色库**：`ethos-roles`（19 份角色 brief + preset 映射）。

## 6 个 preset

| preset | 用途 | 工具边界 |
|---|---|---|
| `ethos` | 主会话 | 全量工具 + goal/plan/team/ralph/workflow |
| `ethos-explore` | 只读检索 | 无写、无编辑、无 shell |
| `ethos-plan` | 只读规划 | 无写、无编辑；有 web |
| `ethos-exec` | 实现 | shell、文件、jobs、todo |
| `ethos-review` | 只读评审 | 无写、无编辑、无 shell |
| `ethos-verify` | 验证 | shell、只读文件、jobs、todo |

主 preset 的 `subagent` 通过 `allowedAgentPresets` 暴露这 5 个子 preset；模型可以按任务选择 `agent_preset`，而不是只靠提示词约束。

## `.ethos/` 产物

```text
.ethos/
├─ state/<sessionId>.json   # Ethos 模式/阶段/任务（本地）
├─ plans/*.md               # 计划与共识计划
├─ handoffs/*.md            # 阶段交接
├─ specs/*.md               # 深访/SDD 规格
├─ verification/*.md        # 证据矩阵与命令日志
├─ research/*.md            # 调研记录
├─ memory.md                # durable 项目记忆（建议提交）
├─ notepad.md               # 工作笔记（建议本地）
└─ wiki/*.md                # 可复用知识（建议提交）
```

`ETHOS_STATE_DIR` 可把状态根移出工作区。状态、计划、handoff、验证默认被 `.ethos/.gitignore` 忽略；`memory.md` 与 `wiki/` 保留给团队共享。

## 与 oh-my-claudecode 的关系

DSH Ethos 受 [oh-my-claudecode](https://github.com/Yeachan-Heo/oh-my-claudecode)（MIT，Copyright (c) 2025 Yeachan Heo）的工作流协议、角色边界与若干技能结构启发，并针对 DSH 重写。没有复制其 hook、MCP 工具、tmux 或安装器代码。完整迁移/剔除矩阵见 [docs/PARITY.md](docs/PARITY.md)。

## 与既有 DSH 编排插件的差异

DSH 生态里已经有 `oh-my-dsh`、`dsh-crew`、`dsh-ensemble`、`dsh-orchestrator` 等项目。DSH Ethos 不以技能数量或调度器功能竞争，差异点是：

- 5 个角色 preset 的工具级强制边界；
- 证据门禁与 `/ethos-doctor`；
- 可审计的 `.ethos/` 状态与 handoff；
- 22 个精选技能，而不是最大化技能数量；
- 纯 JS、零依赖、零构建的 GitHub 直装。

## 设计边界

- 不是发行版，不接管 profile，不提供独立 CLI。
- 不实现 Claude Code hook 兼容层、MCP 工具桥、tmux worker、statusline。
- 不修改全局 `~/.dsh` 配置；只写项目 `.ethos/`。
- HUD、插件市场索引、npm 发布是后续可选项。

## 开发

```sh
node --test tests/*.test.mjs
node scripts/check.mjs
npm pack --dry-run
```

## License

MIT。见 [LICENSE](LICENSE) 与 [NOTICE](NOTICE)。
