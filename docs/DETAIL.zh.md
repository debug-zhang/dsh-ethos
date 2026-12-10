# DSH Ethos — 插件详情

DSH Ethos 是一个 DeepSeek Harness bundle，为多智能体工作提供**角色边界、验证关卡和可审计状态**。

## 它提供什么

- **14 个技能**：两条路径（plan、swarm、autopilot）、内部 execute 剧本、记忆、review、内部 verify 契约，以及 debug、research、pr、init、skillify、roles、cancel。
- **8 个 `/ethos-*` 命令**：两条路径入口、setup、`/ethos doctor`、review、remember 与 cancel。
- **6 个 agent preset**：主 preset `ethos` 与 5 个工具边界不同的子 preset（explore、plan、exec、review、verify）。
- **`.ethos/` 产物**：plans、handoffs、specs、verification、research、memory、wiki。
- **一个 `agent/created` 监听**：只给 `ethos` preset 的会话附加协议与状态上下文。

## 使用

安装后新建会话，选择 **DSH Ethos** preset，然后：

```text
/ethos                 # 状态
/ethos doctor          # 健康检查
/ethos-setup           # 创建 .ethos/
/ethos-plan <task>     # 先计划
/ethos-swarm <task>    # 动手实现，校验者签字
/ethos-autopilot       # 无人值守跑完，或接管已批准的计划
/ethos-review          # 独立评审
/ethos-remember [note] # 回忆，或沉淀记忆、notepad、wiki 页
/ethos-cancel          # 清空 goal、plan、Team 与 Ethos 状态
```

也可以用自然语言触发技能。技能描述里带有触发词，模型通过 `skill` 工具加载。

## 设计边界

- 不接管 profile，不提供独立 CLI，不做发行版。
- 不实现 Claude Code hook 兼容层、MCP 工具桥、tmux worker 或 statusline。
- 不修改全局 `~/.dsh` 配置；只写项目 `.ethos/`。
- 目标、plan、team 与子代理由 DSH 原生服务持有；Ethos 只记录模式/阶段与产物路径。

## 安装要求

- DeepSeek Harness `0.2.2-rc.5` 或同一 minor 系列（`engines.dsh` 已声明）。
- `pnpm` 在 `PATH` 中（`dsh plugin` 使用）。
- 无 `prepare`、无安装期构建：预编译 `dist/` 随包发布；无运行时依赖，GitHub 直装不需要 `allowBuilds`。

## 卸载

```sh
dsh plugin --profile <name> remove dsh-ethos
```

`.ethos/` 是项目产物，不会被卸载删除；需要时手动清理。

## 已知限制

- 需要具备 `commands` 与 `skills` 服务的 profile（Web / Desktop / Standard 一类）；纯 headless 或极简 SDK profile 可能不激活 host 插件。
- `agent_preset` 选择只对 in-process spawn 生效；fork 与外部 subagent 后端不接受 preset 选择。
- 子 preset 不包含技能加载工具，唯一例外是 `ethos-verify`，它加载验证契约；其余子代理只接收自包含简报。
- 命令输出目前只有英文。
- 未实现 HUD；DSH 的 GoalBar、Team 面板、Trajectory 已覆盖实时可见性。
- 未做浏览器内 Slot 视觉验证；插件详情页与图标以实际安装为准。
