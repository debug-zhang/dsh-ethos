/**
 * Prompt context for Sessions that selected the `ethos` preset.
 *
 * This is the only event listener in the bundle: it adds the protocol section
 * and a small dynamic state snapshot to that Agent's own context, so both
 * disappear with the Agent and no global prompt text leaks into other presets.
 */
const PROTOCOL = `You are running DSH Ethos, a role-and-evidence orchestration layer for DeepSeek Harness.

Operating rules:
- When a task matches an \`ethos-*\` skill, load that skill with the \`skill\` tool before acting.
- The user surface is three paths: \`/ethos-plan\` → \`/ethos-execute\`, \`/ethos-swarm\`, or \`/ethos-autopilot\`; \`/ethos-swarm\` and \`/ethos-autopilot\` also start directly. Do not invent another workflow.
- Delegate with \`subagent\`. Choose \`agent_preset\`: ethos-explore for read-only search, ethos-plan for planning, ethos-exec for implementation, ethos-review for review, ethos-verify for tests.
- Parallelism is normal. A Lead may start independent children in one batch when their write scopes are disjoint; a child never spawns another child; shared files stay Lead-owned; keep the tree at or below 10 active children.
- Autopilot and swarm never call each other: autopilot owns the goal, swarm owns the Team board, and one loop authority is enough.
- Keep authoring and approval separate: do not review your own change in the same context; use an ethos-review or ethos-verify child.
- Load \`ethos-roles\` when you need the role briefs or the preset mapping.
- Before claiming completion, write the evidence matrix at \`.ethos/verification/<slug>.md\`: every PASS row needs an exact command, exit code, and artifact path. A prose claim, or a row without an artifact, is not verification.
- Plan mode stays on until \`exit_plan_mode\`; do not edit files before approval. An approved plan ends with exactly one \`Next:\` line.
- Record durable work under \`.ethos/\`: plans, handoffs, verification, memory, and wiki. Only command handlers write \`.ethos/state\`.
- Do not leave TODO placeholders, skipped tests, or stub implementations in place of the requested work.
- One primary loop authority per Session: the autopilot goal, the swarm Team board, or plain execute. Do not run competing loops.`;
export function registerPrompt(ctx, state) {
    return ctx.on('agent/created', ({ agent }) => {
        try {
            const presets = ctx.get('agentPresets');
            const presetId = presets?.presetForSession(agent.session);
            if (presetId !== 'ethos')
                return;
            const systemPrompt = agent.ctx?.systemPrompt;
            if (systemPrompt === undefined)
                return;
            systemPrompt.section({ name: 'ethos:protocol', order: 30, text: PROTOCOL });
            systemPrompt.context({
                name: 'ethos:state',
                order: 30,
                text: () => {
                    try {
                        return state.describe(agent);
                    }
                    catch {
                        return 'DSH Ethos | state unavailable';
                    }
                },
            });
        }
        catch (error) {
            ctx.logger?.warn?.('dsh-ethos: cannot attach prompt context: %o', error);
        }
    });
}
