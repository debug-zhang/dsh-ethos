<p align="center">
  <img src="icon.svg" width="96" alt="DSH Ethos">
</p>

<h1 align="center">DSH Ethos</h1>

<p align="center"><b>DeepSeek Harness 的多智能体编排层：角色边界、验证关卡、可审计状态。</b></p>

[English](README.md) · **简体中文**

<p align="center">
  <a href="https://github.com/debug-zhang/dsh-ethos/actions/workflows/ci.yml"><img alt="CI" src="https://github.com/debug-zhang/dsh-ethos/actions/workflows/ci.yml/badge.svg"></a>
  <a href="https://github.com/debug-zhang/dsh-ethos/releases"><img alt="Release" src="https://img.shields.io/github/v/tag/debug-zhang/dsh-ethos?label=release&color=blue"></a>
  <a href="LICENSE"><img alt="License: MITNC-1.0" src="https://img.shields.io/badge/License-MITNC--1.0-red.svg"></a>
  <!-- no-claude-badge:start --><a href="CLAUDE.md"><img alt="Anthropic Claude: Opted Out" src="https://img.shields.io/badge/Anthropic_Claude-Opted_Out-dc2626.svg"></a><!-- no-claude-badge:end -->
  <img alt="DSH" src="https://img.shields.io/badge/DSH-%5E0.3.0--rc.1-4b5563">
  <img alt="Runtime dependencies: 0" src="https://img.shields.io/badge/runtime%20dependencies-0-2ea043">
</p>

> 计划 → 执行 → 评审 → 验证。角色由工具边界强制，完成必须有证据。

DSH Ethos 是一个 DeepSeek Harness 插件 bundle，把 [oh-my-claudecode](https://github.com/Yeachan-Heo/oh-my-claudecode) 的工作流协议迁移到 DSH 原生能力上。它不模拟 Claude Code 的 Stop hook、MCP 工具桥、tmux worker 或 statusline。目标、plan mode、Team 与子代理由 DSH 持有；Ethos 持有协议、preset 与产物。

[快速开始](#quick-start) · [命令](#commands) · [技能](#skills) · [Preset](#presets) · [架构](#architecture) · [FAQ](#faq) · [安装指南](docs/INSTALL.md)

---

<a id="what-it-is" name="what-it-is"></a>

## 它是什么

- **14 个精选技能**：覆盖计划、执行、评审、验证、自主流程、记忆与工程纪律。
- **8 个 `/ethos-*` 命令**：把每条工作流接入当前 Session。
- **6 个 agent preset**：工具组合即边界，只读评审角色没有写入权限，也没有 shell。
- **可审计的 `.ethos/` 工作区**：计划、交接、规格、验证证据、调研、记忆与 wiki。
- **零运行时依赖、安装期零构建**：预编译 ESM 随 `dist/` 发布，可直接从 GitHub 安装。

<a id="what-it-isnt" name="what-it-isnt"></a>

## 它不是什么

- 不是 DSH 发行版，不接管 profile，不提供独立 CLI。
- 不是 Claude Code 兼容层：没有 hook、MCP 桥、tmux worker 或 statusline。
- 不修改全局 `~/.dsh` 配置，只写项目的 `.ethos/`。
- 不以技能数量竞争；每个技能都对应真实工作流。

<details>
<summary><b>目录</b></summary>

- [为什么是 DSH Ethos](#why)
- [快速开始](#quick-start)
- [命令](#commands)
- [技能](#skills)
- [Preset](#presets)
- [使用流程](#usage-flow)
- [架构](#architecture)
- [产物](#artifacts)
- [与 oh-my-claudecode 的关系](#oh-my-claudecode)
- [与其他 DSH 编排项目的差异](#comparison)
- [FAQ](#faq)
- [故障排查](#troubleshooting)
- [兼容性](#compatibility)
- [开发](#development)
- [贡献](#contributing)
- [安全](#security)
- [许可证](#license)

</details>

<a id="why" name="why"></a>

## 为什么是 DSH Ethos

| 差异点 | 做法 |
|---|---|
| 角色是强制的，不是提示词请求 | 5 个子 preset 用工具组合约束；只读角色拿不到 write、edit 与 shell |
| 完成需要证据 | `/ethos-swarm` 要求证据矩阵：命令、退出码与产物；没有产物不算 PASS |
| 状态可审计 | plans、handoffs、verification、memory、wiki 都在项目 `.ethos/` 下 |
| 精选而非最大 | 14 个技能，让技能目录更便宜、工作流更锐利 |
| 安装期零构建 | `dist/` 内为预编译 ESM、无依赖、无 `prepare`；GitHub 直装不需要 `allowBuilds` |
| 原生映射 | goal / plan mode / Team / subagent / workflow，不模拟 Claude 外壳 |

<a id="quick-start" name="quick-start"></a>

## 快速开始

**要求**：DeepSeek Harness `0.3.0-rc.1` 或更新的 0.3.x，`pnpm` 在 `PATH` 中。

装进一个 DSH profile。把 `<name>` 换成你的 profile（`web`、`desktop`、`tui` 等）：

```sh
dsh plugin --profile <name> add github:debug-zhang/dsh-ethos
```

从本地 checkout 安装：

```sh
dsh plugin --profile <name> add /absolute/path/to/dsh-ethos
```

也可以在 Web UI 里用 **Plugins → Add plugin** 选择目录。安装后重启 profile，或让 HMR 重新组合。

然后：

1. 新建 Session，选择 **DSH Ethos** preset。
2. 运行 `/ethos`，查看模式、goal、plan、Team 与产物路径。
3. 运行 `/ethos-setup`，创建项目 `.ethos/` 工作区。
4. 选一条路径：

| 路径 | 起点 |
|---|---|
| 先规划，再把计划交给蜂群 | `/ethos-plan <任务>` |
| 动手实现：单切片或多切片，始终配独立校验者 | `/ethos-swarm <任务>` |
| 从想法或已批准计划无人值守跑完 | `/ethos-autopilot [想法或计划]` |

批准后的计划最后一行是 `Next:`——`Next: autopilot` 或 `Next: swarm (<S> slices, disjoint write scopes)`，规划阶段直接给出该走哪条路径。`/ethos-swarm` 与 `/ethos-autopilot` 也可以直接启动。

自然语言也能触发，例如“用 autopilot 做一个 REST API”“swarm 审计 src 和 docs”（swarm 需要 DSH Ethos preset）。技能描述里带有触发词。

卸载：`dsh plugin --profile <name> remove dsh-ethos`。

<a id="commands" name="commands"></a>

## 命令

| 命令 | 作用 |
|---|---|
| `/ethos` | 显示模式、goal、plan、Team 与产物路径 |
| `/ethos doctor` | 健康检查：preset、技能、命令、swarm lanes、状态、git 与可选 `gh` |
| `/ethos-setup` | 创建 `.ethos/` 与本地 gitignore |
| `/ethos-plan` | 进入 plan mode，澄清需求，最后给出一行 `Next:` |
| `/ethos-autopilot` | 从想法启动，或采用本会话记录的计划 |
| `/ethos-swarm` | 唯一的实现入口：单切片或多切片，始终配独立校验者 |
| `/ethos-review` | 独立的标准轴、意图轴与简化轴评审 |
| `/ethos-remember` | 召回或写入 memory、notepad、wiki |
| `/ethos-cancel` | 清理 goal、plan、Team 与 Ethos 状态 |

`/ethos-swarm` 按切片数量自动选择执行方式：一个切片走单车道顺序执行，多个切片走并行车道，每次运行都以独立校验者的裁决收尾。

`/ethos-review` 是旁路：swarm 与 autopilot 会自行调用独立评审，你也可以手动跑一次要第二意见。

<a id="skills" name="skills"></a>

## 技能

**两条路径** — [plan](skills/ethos-plan/SKILL.md)、[swarm](skills/ethos-swarm/SKILL.md)、[autopilot](skills/ethos-autopilot/SKILL.md)。[execute](skills/ethos-execute/SKILL.md) 是蜂群的单切片剧本，没有自己的命令。

**记忆** — [remember](skills/ethos-remember/SKILL.md)：召回、写入、整理三合一。

**评审与验证** — [review](skills/ethos-review/SKILL.md) 是独立评审；[verify](skills/ethos-verify/SKILL.md) 是内部只读契约，由蜂群与校验者子代理加载，没有命令。

**工程纪律** — [debug](skills/ethos-debug/SKILL.md)、[research](skills/ethos-research/SKILL.md)、[pr](skills/ethos-pr/SKILL.md)、[init](skills/ethos-init/SKILL.md)、[skillify](skills/ethos-skillify/SKILL.md)。

**角色库** — [roles](skills/ethos-roles/SKILL.md)：19 份角色 brief 与 preset 映射。

<a id="presets" name="presets"></a>

## Preset

| Preset | 用途 | 工具边界 |
|---|---|---|
| `ethos` | 主会话 | 全量工具 + goal、plan mode、Team、workflow |
| `ethos-explore` | 只读检索 | 无 write、edit、shell |
| `ethos-plan` | 只读规划 | 无 write、edit；有 web 抓取与搜索 |
| `ethos-exec` | 实现 | shell、文件、jobs、todo |
| `ethos-review` | 只读评审 | 无 write、edit、shell |
| `ethos-verify` | 验证 | shell、只读文件、jobs、todo；可加载 skill |

主 preset 通过 `allowedAgentPresets` 暴露 5 个子 preset，模型按任务选择 `agent_preset`，而不是只靠提示词约束。未指定 `agent_preset` 的 `subagent` 默认使用 `ethos-exec`。每个子 preset 的描述都以「由 DSH Ethos 自动委派，通常无需手动选择」开头——你只需要选主 preset **DSH Ethos**，角色由编排层决定。

<a id="usage-flow" name="usage-flow"></a>

## 使用流程

按体量挑入口。入口决定谁来做，不改变什么算完成——所有路径都收在同一个关卡：一个独立验证者，以及能打开的证据。

```mermaid
flowchart TD
  T(["Task or idea"]) --> CLEAR{"Scope clear?"}
  CLEAR -->|"no"| PLAN["/ethos-plan: clarify, end with one Next: line"]
  PLAN --> OK{"Plan approved?"}
  OK -->|"not yet"| PLAN
  CLEAR -->|"yes"| PICK{"How much work?"}
  OK -->|"yes"| PICK
  PICK -->|"one slice"| S1["/ethos-swarm: single lane"]
  PICK -->|"many slices"| S2["/ethos-swarm: parallel lanes"]
  PICK -->|"unattended"| AP["/ethos-autopilot: six phases"]
  S1 --> V["independent verifier"]
  S2 --> V
  AP --> V
  V --> EV{"evidence matrix and verdict file exist?"}
  EV -->|"yes"| DONE(["handoff written, goal or team tasks complete"])
  EV -->|"no"| FIX["fix the real failure, re-run"]
  FIX --> V
```

`/ethos-swarm` 需要 **DSH Ethos** preset，并会拒绝 Standard Session；`/ethos-autopilot` 在 Standard 下也能跑（那里有 goal 工具），但只有 Ethos preset 才提供子角色。两条路径都建议先跑 `/ethos-setup` 建好项目工作区。`/ethos-plan` 是唯一会停下来等你批准的入口——plan mode 保持到你批准，结束时只留一行 `Next:`；想法模糊时 `/ethos-autopilot` 会先问一个澄清问题。`/ethos-swarm` 按体量自动选单通道或多通道，并在本轮内修掉自己的失败；`/ethos-autopilot` 走完六个阶段，收在同一个关卡；`/ethos-review` 在动手路径之外，按需跑同一套标准。没有落在 `.ethos/verification/` 的产物，就不算 PASS。

<details>
<summary>ASCII 版</summary>

```text
task or idea
  │
  ├─ scope clear? ─ no ─▶ /ethos-plan: clarify, ends with one Next: line
  │                        not yet ─▶ revise, stay in plan mode
  │                        approved ─▶ how much work?
  │
  └─ yes ─▶ how much work?
              │
              ├─ one slice ────▶ /ethos-swarm: single lane
              ├─ many slices ──▶ /ethos-swarm: parallel lanes
              └─ unattended ───▶ /ethos-autopilot: six phases
                                   │
                                   ▼
                    independent verifier
                                   │
              evidence matrix and verdict file exist?
                 ├─ yes ──▶ handoff written, goal or team tasks complete
                 └─ no ───▶ fix the real failure, then re-run the verifier
```

</details>

<a id="architecture" name="architecture"></a>

## 架构

```mermaid
flowchart TB
  HOST["one ethos-host row: registers commands, skills, and the state service"]
  U(["Human"]) --> CMD["/ethos-* commands (8)"]
  HOST -.-> CMD
  HOST -.-> SKL["ethos-* skills (14)"]
  CMD -->|"one follow-up turn"| LEAD["session plane: the Lead, protocol + state context"]
  LEAD -->|"the model loads a skill"| SKL

  subgraph CHILD["child presets"]
    RO["explore, plan, review: read-only"]
    EX["exec: shell, write, edit"]
    VF["verify: shell, read-only files"]
  end
  SKL -->|"subagent"| CHILD

  NATIVE["DSH native state: goal, plan mode, Team board"]
  CMD -->|"may set them"| NATIVE
  SKL -.->|"drives and reads"| NATIVE
  HOST -.->|"agent/created: ethos sessions only"| LEAD

  ST["state: mode and phase"]
  CMD -->|"writes the mode"| ST
```

| 产物 | 写入者 |
|---|---|
| `.ethos/state/` | 命令处理器，经状态服务落盘 |
| `.ethos/plans/`、`.ethos/handoffs/` | Lead —— 主 `ethos` 会话 |
| `.ethos/verification/` | `ethos-verify` 子代理写判定与矩阵；Lead 写验收套件、run ledger 与 handoff |
| goal、plan mode、Team board | 由 DSH 持有；命令按需设置，Ethos 不复制进 `.ethos/` |

一个 host 行（`ethos-host`，`dist/index.js`）在 profile 内注册 8 个命令、14 个技能与状态服务；`agent/created` 监听只为 preset 是 `ethos` 的 Session 附加协议与状态上下文。命令不直接驱动模型：由状态服务写入 mode，按需触碰原生服务，再注入一轮 follow-up，告诉模型该加载哪个技能。**Lead 就是主 `ethos` 会话**——它加载技能、派发 5 个子 preset、并整合它们返回的结果；工具清单就是角色边界。图里只画只有一个作者的写入，其余写入者见上方表格；goal、plan mode、Team board 由 DSH 持有。更细的实现说明见 [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)。

<details>
<summary>ASCII 版</summary>

```text
one ethos-host row registers commands (8), skills (14), and the state service
  │  and attaches the protocol to ethos sessions through agent/created
  ▼
human ─▶ /ethos-* commands (8)
  │
  ├─ writes the mode ───────▶ state: mode and phase
  │
  ├─ may set them ──────────▶ DSH native state: goal · plan mode · Team board
  │                             ▲ owned by DSH, not copied into the artifacts
  │
  └─ one follow-up turn ─▶ session plane: the Lead, protocol + state context
                                │ the model loads a skill
                                ▼
                           ethos-* skills (14)
                                ├─ subagent ─▶ child presets
                                │                ├─ explore, plan, review: read-only
                                │                ├─ exec: shell, write, edit
                                │                └─ verify: shell, read-only files
                                └┈ drives and reads the native state
```

</details>

<a id="artifacts" name="artifacts"></a>

## 产物

```text
.ethos/
├─ state/<sessionId>.json   # 按 Session 的模式/阶段/任务（本地）
├─ plans/*.md               # 计划与共识计划（本地）
├─ handoffs/*.md            # 阶段交接（本地）
├─ specs/*.md               # 计划规格（可共享）
├─ verification/*.md        # 证据矩阵与命令日志（本地）
├─ research/*.md            # 调研记录（本地）
├─ memory.md                # durable 项目记忆（可共享）
├─ notepad.md               # 工作笔记（本地）
└─ wiki/index.md            # 可复用知识（可共享）
```

`.ethos/.gitignore` 忽略 `state/`、`plans/`、`handoffs/`、`verification/`、`research/`、`notepad.md` 与 `config.json`。需要团队共享时提交 `specs/`、`memory.md` 与 `wiki/`。

设置 `ETHOS_STATE_DIR` 可把产物根移出工作区。

<a id="oh-my-claudecode" name="oh-my-claudecode"></a>

## 与 oh-my-claudecode 的关系

DSH Ethos 受 [oh-my-claudecode](https://github.com/Yeachan-Heo/oh-my-claudecode)（MIT，Copyright (c) 2025 Yeachan Heo）的工作流协议、角色边界与若干技能结构启发，并针对 DSH 重写。没有复制其 hook、MCP 工具、tmux 或安装器代码。完整迁移/剔除矩阵见 [docs/PARITY.md](docs/PARITY.md)。

<a id="comparison" name="comparison"></a>

## 与其他 DSH 编排项目的差异

DSH 生态里已经有 `oh-my-dsh`、`dsh-crew`、`dsh-ensemble`、`dsh-orchestrator` 等项目。DSH Ethos 不在技能数量或调度器功能上竞争，差异点有五条：

- 5 个只读或能力受限角色的工具级强制边界。
- 证据门禁与 `/ethos doctor`，而不是靠自称完成。
- 项目内可审计的 `.ethos/` 状态与交接。
- 14 个精选技能，而不是最大化技能目录。
- 预编译 ESM、零运行时依赖、安装期零构建，可从 GitHub 直装。

<a id="faq" name="faq"></a>

## FAQ

**必须用 DSH Ethos preset 吗？普通 preset 能用命令吗？**
只要 profile 提供 `commands` 与 `skills` 服务，大多数命令就能用；但角色边界由 Ethos 的 preset 强制。用 Standard preset 时你得到工作流，但没有工具级保证。`/ethos-swarm` 是例外：它要求 DSH Ethos preset，会拒绝 Standard 会话，因为 lane 角色依赖 `agent_preset`。见 [docs/INSTALL.md](docs/INSTALL.md#standard-preset-compatibility)。

**为什么 `/ethos-plan` 不改文件？**
它会选中 DSH plan mode 并启动规划技能。在批准之前 plan mode 一直生效，实现不会悄悄开始。

**Ethos 把状态放在哪里？**
`.ethos/state/<sessionId>.json`，除非用 `ETHOS_STATE_DIR` 移走根目录。该文件只存模式、阶段与任务；goal、plan mode、Team 由 DSH 持有。

**哪些东西应该提交？**
`specs/`、`memory.md`、`wiki/`。plans、handoffs、验证日志、调研记录与按 Session 的状态默认留在本地。

**子代理能加载 `ethos-*` 技能吗？**
子 preset 不包含技能加载工具。请给子代理自包含的任务简报，技能协议由父代理持有。

**为什么只有 14 个技能？**
更小的技能目录让路由更便宜、单个技能更锐利。与 oh-my-claudecode 的取舍矩阵见 [docs/PARITY.md](docs/PARITY.md)。

**Windows 支持吗？**
支持。preset 在 Windows 上提供 `pwsh`，其他平台提供 `bash`，二者按平台互斥。

**能固定版本吗？**
可以：`dsh plugin --profile <name> add github:debug-zhang/dsh-ethos#v0.2.9`（或 commit SHA）。改 pin 时先 remove 再 add。

**会改我的全局配置吗？**
不会。它在 profile 里注册技能、命令、preset 与状态服务；项目产物写入 `.ethos/`。

**有 npm 包吗？**
没有。请从 GitHub 安装；仓库是唯一事实来源。

<a id="troubleshooting" name="troubleshooting"></a>

## 故障排查

- **`/ethos` 未知** — bundle 没有在这个 profile 生效。运行 `/ethos doctor`，并核对 `npm run check:pack` / `npm run verify:install` 的注册计数（`skills=14 commands=8`）。`--dump-config` 里有 `ethos-host` 行不算证明：0.1.4 与 0.1.5 能看到该行却什么也没注册。然后重启 profile。
- **找不到 DSH Ethos preset** — patch 层没加载。确认 profile 已列出该 bundle，并重启而不是只刷新页面。
- **follow-up 没有启动** — 命令需要可交互 Session；命令结果会明确说明，而不是假装成功。
- **0.1.2 及更早版本子 preset 启动失败** — 升级到 0.1.3。旧版本缺少 `tool-todo` 的必填配置，`ethos-plan`、`ethos-exec`、`ethos-verify` 无法实例化。

更多见 [docs/INSTALL.md](docs/INSTALL.md#troubleshooting)。

<a id="compatibility" name="compatibility"></a>

## 兼容性

- **DSH**：`^0.3.0-rc.1`（`engines.dsh`）。不兼容的范围会拒绝安装与启动。
- **Profile**：任何提供 `commands` 与 `skills` 服务的 profile，例如 Web、Desktop、Standard。
- **平台**：macOS 与 Linux 用 `bash`，Windows 用 `pwsh`。
- **Node**：无运行时依赖；包内是预编译 JavaScript，凡能跑 DSH 的环境都能加载。开发（直接执行 TypeScript 的测试与 `scripts/check.ts`）需要 Node `>=22.18`，源码安装时以 `engines.node` 声明。

<a id="development" name="development"></a>

## 开发

以下命令在源码 checkout 内运行；`tests/`、`scripts/`、`src/` 不随 npm 产物发布。

```sh
npm ci                  # 仅开发用的 TypeScript 工具链
npm run typecheck       # 对 src/、tests/、scripts/ 做严格 tsc 检查
npm run build           # 把 src/ 编译进已入库的 dist/
node --test tests/*.test.ts
node scripts/check.ts
npm pack --dry-run
npm run check:release   # 仅在已打 tag 的发版提交上运行
```

`node scripts/check.ts` 是离线健康检查，覆盖 manifest、技能、preset、locale、文档，以及 TypeScript 不变量（无手写 JavaScript、`dist/` 与 `src/` 一一对应、类型逃逸有上限）。`node scripts/release-check.ts` 是以 tag 为锚的发版门禁：干净工作区、`HEAD == origin/main`、annotated tag 与 `package.json` 一致、CHANGELOG 首节与版本一致。

<a id="contributing" name="contributing"></a>

## 贡献

提交 PR 前请读 [CONTRIBUTING.md](CONTRIBUTING.md)。Bug 报告最有用的内容是 `/ethos doctor` 输出与准确的 DSH 版本。

<a id="security" name="security"></a>

## 安全

漏洞请通过 GitHub Security Advisories 私下报告，见 [SECURITY.md](SECURITY.md)。不要在公开 issue 里披露漏洞。

<a id="license" name="license"></a>

## 许可证

MITNC-1.0（MIT + NO CLAUDE）。见 [LICENSE](LICENSE) 与 [NOTICE](NOTICE)。

---

<p align="center">如果 DSH Ethos 帮你省了一轮评审，欢迎 <a href="https://github.com/debug-zhang/dsh-ethos">给仓库点个 star</a>，让更多 DSH 用户找到它。</p>
