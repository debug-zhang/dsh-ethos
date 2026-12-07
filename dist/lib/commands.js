/**
 * Human command surface.
 *
 * Commands run in the command plane, not as model messages. Each workflow
 * command records the intended mode and then hands one ordinary user message
 * to the live Agent so the model loads the matching skill and starts a turn.
 */
import { EXPECTED_COMMANDS, runDoctor } from "./doctor.js";
import { describeError } from "./errors.js";
import { deliverFollowup } from "./messages.js";
import { resolveService } from "./services.js";
const MAX_GOAL_ROUNDS = 12;
function ok(text) {
    return { kind: 'success', text };
}
function fail(text) {
    return { kind: 'error', text };
}
function truncate(text, limit = 120) {
    const value = String(text ?? '');
    return value.length <= limit ? value : `${value.slice(0, limit - 1)}…`;
}
function taskText(rawInput) {
    return String(rawInput ?? '').trim();
}
function skillInvocation(command, skill, task, note = '') {
    const taskPart = task === ''
        ? '\n\nNo task text was provided. Ask the user for the target, then continue.'
        : `\n\nTask:\n${task}`;
    const notePart = note === '' ? '' : `\n\n${note}`;
    return `DSH Ethos command /${command}.\n\nLoad the \`${skill}\` skill with the \`skill\` tool now and follow it exactly.${taskPart}${notePart}`;
}
function ensureGoal(ctx, agent, objective) {
    const goals = resolveService(ctx, agent, 'goals');
    if (goals === undefined)
        return { goal: null, warning: 'goal service is unavailable in this profile' };
    try {
        const current = goals.get(agent);
        if (current === undefined || current === null) {
            return { goal: goals.create(agent, { objective, maxGoalRounds: MAX_GOAL_ROUNDS }), warning: null };
        }
        if (current.phase === 'active')
            return { goal: current, warning: null };
        if (current.phase === 'paused' || current.phase === 'blocked') {
            try {
                return {
                    goal: goals.resume(agent, { id: current.id, revision: current.revision }),
                    warning: null,
                };
            }
            catch {
                // Fall through to clear-and-create when the round budget is exhausted.
            }
        }
        goals.clear(agent, { id: current.id, revision: current.revision });
        return { goal: goals.create(agent, { objective, maxGoalRounds: MAX_GOAL_ROUNDS }), warning: null };
    }
    catch (error) {
        return { goal: null, warning: `goal not armed: ${describeError(error)}` };
    }
}
/**
 * Modes that own a session loop.
 *
 * Only these refuse a second loop. `plan` and `execute` are deliberately absent:
 * `plan → execute` is an intended path, and `interview`, `review`, `verify`, and
 * `ralplan` are passes the human drives one step at a time rather than loops that
 * keep running on their own.
 */
const LOOP_MODES = Object.freeze(['autopilot', 'ralph', 'team', 'swarm']);
/**
 * Render a target command as the phrase that follows "before starting".
 *
 * `/ethos-swarm` and `/ethos-team` read as nouns and need an article. The swarm
 * goal refusal is already pinned by a test, so this keeps that wording
 * byte-identical rather than renaming a message no acceptance criterion asks to
 * change.
 */
function loopStartPhrase(target) {
    if (target === 'swarm')
        return 'a swarm';
    if (target === 'team')
        return 'a team';
    return target;
}
/**
 * Refuse a command that would arm a second loop authority in this session.
 *
 * The invariant "one primary loop authority per Session" is already claimed by
 * the prompt and five skill/doc passages, but prose cannot observe another
 * command's arming. This is the only layer that can: it runs before the
 * follow-up turn is delivered and before the handler writes state, and it reads
 * the two records a loop leaves behind — the DSH goal and `.ethos/state`.
 *
 * `target` is exempt from the goal branch, not from the mode branch.
 * `/ethos-autopilot` keeps that exemption so `ensureGoal` can adopt, resume, or
 * replace a goal, but the exemption only decides anything while no loop mode is
 * recorded: once autopilot has written its own mode, a second `/ethos-autopilot`
 * is refused like any other re-arm. That is the hole this closes (a second
 * `/ethos-swarm` used to pass every check it had), so do not "restore" adopt by
 * exempting autopilot from the mode branch.
 */
function refuseCompetingLoop(ctx, state, agent, target) {
    try {
        const goal = resolveService(ctx, agent, 'goals')?.get(agent);
        if (target !== 'autopilot' && goal !== null && goal !== undefined
            && (goal.phase === 'active' || goal.phase === 'paused' || goal.phase === 'blocked')) {
            return fail(`The session already has a goal (${goal.phase}); run /ethos-cancel before starting ${loopStartPhrase(target)}.`);
        }
    }
    catch (error) {
        // A goal read failure blocks every target except autopilot, which already
        // reports it as an in-session warning through `ensureGoal`.
        if (target !== 'autopilot')
            return fail(`cannot read the session goal: ${describeError(error)}`);
    }
    const mode = state.read(agent).mode;
    if (LOOP_MODES.includes(mode)) {
        return fail(`The session already runs ${mode}; run /ethos-cancel before starting ${loopStartPhrase(target)}.`);
    }
    return null;
}
function clearGoal(ctx, agent) {
    const goals = resolveService(ctx, agent, 'goals');
    if (goals === undefined)
        return 'goal service unavailable';
    try {
        const current = goals.get(agent);
        if (current === undefined || current === null)
            return 'no goal';
        goals.clear(agent, { id: current.id, revision: current.revision });
        return `cleared ${current.phase} goal`;
    }
    catch (error) {
        return `goal not cleared: ${describeError(error)}`;
    }
}
function formatStatus(state, agent) {
    const status = state.status(agent);
    const goal = status.goal === null
        ? 'none'
        : `${status.goal.phase} ${status.goal.roundsStarted}/${status.goal.maxGoalRounds}`;
    return [
        'DSH Ethos — roles, gates, evidence.',
        `Mode: ${status.mode}${status.phase === null ? '' : ` / ${status.phase}`}${status.task === null ? '' : ` — ${truncate(status.task)}`}`,
        `Goal: ${goal} | Plan: ${status.planActive ? 'on' : 'off'} | Team: ${status.teamActive ? 'on' : 'off'}`,
        `Artifacts: ${status.root}`,
        `State: ${status.statePath}`,
        'Workflows: /ethos-plan, /ethos-execute, /ethos-review, /ethos-verify, /ethos-team, /ethos-swarm, /ethos-autopilot, /ethos-ralph, /ethos-ralplan, /ethos-interview.',
        'Utilities: /ethos-setup, /ethos-doctor, /ethos-remember, /ethos-cancel.',
    ].join('\n');
}
export function registerCommands(ctx, state) {
    const disposers = [];
    const register = (definition) => {
        disposers.push(ctx.commands.register(definition));
    };
    register({
        name: 'ethos',
        description: 'Show DSH Ethos mode, goal, plan, team, and artifact status',
        handler: ({ agent }) => ok(formatStatus(state, agent)),
    });
    register({
        name: 'ethos-setup',
        description: 'Create the project .ethos workspace and local gitignore',
        handler: ({ agent }) => {
            try {
                const layout = state.ensureScaffold(agent);
                const created = layout.created.length === 0
                    ? 'Everything already existed.'
                    : layout.created.map(path => `- ${path}`).join('\n');
                return ok([
                    'DSH Ethos workspace ready.',
                    `Root: ${layout.root}`,
                    created,
                    '',
                    'Commit .ethos/memory.md, .ethos/wiki/, and .ethos/specs/ if you want shared project artifacts; keep state/, plans/, handoffs/, verification/, research/, prd.json, and config.json local.',
                    'Optional: add one pointer line to AGENTS.md: "For multi-agent workflows, use dsh-ethos (/ethos)."',
                ].join('\n'));
            }
            catch (error) {
                return fail(`cannot create .ethos: ${describeError(error)}`);
            }
        },
    });
    register({
        name: 'ethos-doctor',
        description: 'Check presets, skills, commands, state, git, and optional gh',
        handler: async ({ agent }) => {
            const report = await runDoctor(ctx, state, agent);
            const verdict = report.ok ? 'PASS' : 'FAIL — repair the failing rows before relying on the preset.';
            return {
                kind: report.ok ? 'success' : 'error',
                text: [...report.lines, '', verdict].join('\n'),
            };
        },
    });
    register({
        name: 'ethos-plan',
        description: 'Enter plan mode and run the ethos-plan workflow',
        input: { hint: '<task>' },
        handler: ({ agent, rawInput }) => {
            const task = taskText(rawInput);
            const planMode = resolveService(ctx, agent, 'planMode');
            let planNote = 'Plan mode service is unavailable; follow the skill manually.';
            try {
                if (planMode !== undefined) {
                    const result = planMode.set(agent, true);
                    planNote = result === 'committed'
                        ? 'Plan mode is on. Do not edit files until the user approves the plan.'
                        : 'Plan mode is queued for the next accepted step. Do not edit files until approval.';
                }
            }
            catch (error) {
                planNote = `Plan mode could not be selected: ${describeError(error)}`;
            }
            state.write(agent, { mode: 'plan', phase: 'planning', task: task === '' ? null : task });
            try {
                deliverFollowup(agent, skillInvocation('ethos-plan', 'ethos-plan', task, planNote));
                return ok('DSH Ethos plan started. Plan mode is active; approval is required before implementation.');
            }
            catch (error) {
                return fail(`plan armed but the follow-up turn could not start: ${describeError(error)}`);
            }
        },
    });
    register({
        name: 'ethos-autopilot',
        description: 'Start the phased autonomous workflow with a durable DSH goal',
        input: { hint: '<idea or task>' },
        handler: ({ agent, rawInput }) => {
            const task = taskText(rawInput);
            if (task === '')
                return fail('Usage: /ethos-autopilot <idea or task>');
            const competing = refuseCompetingLoop(ctx, state, agent, 'autopilot');
            if (competing !== null)
                return competing;
            const { goal, warning } = ensureGoal(ctx, agent, task);
            state.write(agent, {
                mode: 'autopilot',
                phase: 'expansion',
                task,
                goalId: goal?.id ?? null,
            });
            const goalNote = goal === null
                ? `The goal could not be armed: ${warning ?? 'unknown reason'}. Continue in-session and report the limitation.`
                : `A durable DSH goal is active (${MAX_GOAL_ROUNDS} rounds max). One loop authority only: do not also start ralph or Team.`;
            try {
                deliverFollowup(agent, skillInvocation('ethos-autopilot', 'ethos-autopilot', task, goalNote));
                return ok(goal === null
                    ? 'DSH Ethos autopilot started without a goal; see the follow-up turn for the limitation.'
                    : 'DSH Ethos autopilot started with a durable goal.');
            }
            catch (error) {
                return fail(`autopilot state was written but the follow-up turn could not start: ${describeError(error)}`);
            }
        },
    });
    register({
        name: 'ethos-ralph',
        description: 'Run the ralph fresh-agent loop against a PRD-style objective',
        input: { hint: '<task>' },
        handler: ({ agent, rawInput }) => {
            const task = taskText(rawInput);
            if (task === '')
                return fail('Usage: /ethos-ralph <task>');
            const competing = refuseCompetingLoop(ctx, state, agent, 'ralph');
            if (competing !== null)
                return competing;
            state.write(agent, { mode: 'ralph', phase: 'prd', task });
            try {
                deliverFollowup(agent, skillInvocation('ethos-ralph', 'ethos-ralph', task, 'Use the native `ralph` tool for fresh-agent rounds. Do not create a competing goal or Team board. Completion and blockers are worker reports; verify them before claiming success.'));
                return ok('DSH Ethos ralph started. The skill will build the PRD and use the native ralph tool.');
            }
            catch (error) {
                return fail(`ralph armed but the follow-up turn could not start: ${describeError(error)}`);
            }
        },
    });
    register({
        name: 'ethos-ralplan',
        description: 'Run planner → architect → critic consensus planning',
        input: { hint: '<task>' },
        handler: ({ agent, rawInput }) => {
            const task = taskText(rawInput);
            if (task === '')
                return fail('Usage: /ethos-ralplan <task>');
            state.write(agent, { mode: 'ralplan', phase: 'draft', task });
            try {
                deliverFollowup(agent, skillInvocation('ethos-ralplan', 'ethos-ralplan', task));
                return ok('DSH Ethos ralplan started. Three independent planning passes will run before the final plan.');
            }
            catch (error) {
                return fail(`ralplan armed but the follow-up turn could not start: ${describeError(error)}`);
            }
        },
    });
    register({
        name: 'ethos-interview',
        description: 'Run the Socratic deep interview with an ambiguity gate',
        input: { hint: '<idea>' },
        handler: ({ agent, rawInput }) => {
            const task = taskText(rawInput);
            state.write(agent, { mode: 'interview', phase: 'clarify', task: task === '' ? null : task });
            try {
                deliverFollowup(agent, skillInvocation('ethos-interview', 'ethos-deep-interview', task));
                return ok('DSH Ethos interview started. The skill will ask one focused question at a time.');
            }
            catch (error) {
                return fail(`interview armed but the follow-up turn could not start: ${describeError(error)}`);
            }
        },
    });
    register({
        name: 'ethos-team',
        description: 'Enable Team mode and run the staged team workflow',
        input: { hint: '<task>' },
        handler: async ({ agent, rawInput }) => {
            const task = taskText(rawInput);
            const competing = refuseCompetingLoop(ctx, state, agent, 'team');
            if (competing !== null)
                return competing;
            const teams = resolveService(ctx, agent, 'agentTeams');
            if (teams === undefined)
                return fail('Team service is unavailable in this profile.');
            try {
                await teams.setEnabled(agent, true);
            }
            catch (error) {
                return fail(`cannot enable Team mode: ${describeError(error)}`);
            }
            state.write(agent, { mode: 'team', phase: 'plan', task: task === '' ? null : task });
            try {
                deliverFollowup(agent, skillInvocation('ethos-team', 'ethos-team', task, 'Team mode is on. Create shared tasks with team_task_create before spawning teammates, and keep stage handoffs in .ethos/handoffs/.'));
                return ok('Team mode enabled. DSH Ethos team workflow started.');
            }
            catch (error) {
                return fail(`Team mode enabled but the follow-up turn could not start: ${describeError(error)}`);
            }
        },
    });
    register({
        name: 'ethos-swarm',
        description: 'Enable Team mode and run a parallel swarm with an independent verifier',
        input: { hint: '<task>' },
        handler: async ({ agent, rawInput }) => {
            const task = taskText(rawInput);
            if (task === '')
                return fail('Usage: /ethos-swarm <task>');
            const competing = refuseCompetingLoop(ctx, state, agent, 'swarm');
            if (competing !== null)
                return competing;
            const presets = resolveService(ctx, agent, 'agentPresets');
            if (presets === undefined) {
                return fail('Agent preset service is unavailable; /ethos-swarm requires the DSH Ethos preset.');
            }
            let presetId;
            try {
                presetId = presets.presetForSession(agent.session);
            }
            catch (error) {
                return fail(`cannot read the session preset: ${describeError(error)}`);
            }
            if (presetId !== 'ethos') {
                return fail(`/ethos-swarm requires the DSH Ethos preset (current: ${presetId ?? 'unknown'}); switch the session preset and retry.`);
            }
            const planMode = resolveService(ctx, agent, 'planMode');
            try {
                if (planMode?.get(agent)?.active === true) {
                    return fail('Plan mode is on; leave plan mode before starting a swarm.');
                }
            }
            catch (error) {
                return fail(`cannot read plan mode: ${describeError(error)}`);
            }
            const teams = resolveService(ctx, agent, 'agentTeams');
            if (teams === undefined)
                return fail('Team service is unavailable in this profile.');
            try {
                await teams.setEnabled(agent, true);
            }
            catch (error) {
                return fail(`cannot enable Team mode: ${describeError(error)}`);
            }
            state.write(agent, { mode: 'swarm', phase: 'fanout', task });
            try {
                deliverFollowup(agent, skillInvocation('ethos-swarm', 'ethos-swarm', task, 'Team mode is on. You are the thin lead: capture the baseline, slice the work, create Team tasks with disjoint write scopes for write lanes and no write scope for audit lanes, spawn one worker per independent slice, up to 4 workers, and 1 verifier together, then end your turn. Workers inherit this session\'s model. Do not create a goal, a ralph loop, or a plan. The verifier is independent and the author must not complete before PASS.'));
                return ok('DSH Ethos swarm started. Team mode enabled; the lead will capture the baseline and spawn lanes plus a verifier.');
            }
            catch (error) {
                return fail(`swarm armed but the follow-up turn could not start: ${describeError(error)}`);
            }
        },
    });
    register({
        name: 'ethos-execute',
        description: 'Carry an approved task through to verified code',
        input: { hint: '<task>' },
        handler: ({ agent, rawInput }) => {
            const task = taskText(rawInput);
            state.write(agent, { mode: 'execute', phase: 'build', task: task === '' ? null : task });
            try {
                deliverFollowup(agent, skillInvocation('ethos-execute', 'ethos-execute', task));
                return ok('DSH Ethos execute started.');
            }
            catch (error) {
                return fail(`execute armed but the follow-up turn could not start: ${describeError(error)}`);
            }
        },
    });
    register({
        name: 'ethos-verify',
        description: 'Prove the change works and record an evidence matrix',
        input: { hint: '[target]' },
        handler: ({ agent, rawInput }) => {
            const task = taskText(rawInput);
            state.write(agent, { mode: 'verify', phase: 'verify', task: task === '' ? null : task });
            try {
                deliverFollowup(agent, skillInvocation('ethos-verify', 'ethos-verify', task));
                return ok('DSH Ethos verify started. Every PASS row needs an artifact and an exit code.');
            }
            catch (error) {
                return fail(`verify armed but the follow-up turn could not start: ${describeError(error)}`);
            }
        },
    });
    register({
        name: 'ethos-review',
        description: 'Review a change on independent standards and intent axes',
        input: { hint: '[target]' },
        handler: ({ agent, rawInput }) => {
            const task = taskText(rawInput);
            state.write(agent, { mode: 'review', phase: 'review', task: task === '' ? null : task });
            try {
                deliverFollowup(agent, skillInvocation('ethos-review', 'ethos-review', task));
                return ok('DSH Ethos review started. The author must not be the same active context as the reviewer.');
            }
            catch (error) {
                return fail(`review armed but the follow-up turn could not start: ${describeError(error)}`);
            }
        },
    });
    register({
        name: 'ethos-remember',
        description: 'Review durable project knowledge and update .ethos memory',
        input: { hint: '[note]' },
        handler: ({ agent, rawInput }) => {
            const task = taskText(rawInput);
            try {
                deliverFollowup(agent, skillInvocation('ethos-remember', 'ethos-remember', task, 'Read .ethos/memory.md, .ethos/notepad.md, and .ethos/wiki/ before writing. Do not overwrite existing entries silently.'));
                return ok('DSH Ethos remember started.');
            }
            catch (error) {
                return fail(`remember could not start: ${describeError(error)}`);
            }
        },
    });
    register({
        name: 'ethos-cancel',
        description: 'Stop Ethos modes, clear the goal, plan, and Team selections',
        handler: async ({ agent }) => {
            const previousMode = state.read(agent).mode;
            const notes = [];
            notes.push(clearGoal(ctx, agent));
            const planMode = resolveService(ctx, agent, 'planMode');
            if (planMode === undefined)
                notes.push('plan service unavailable');
            else {
                try {
                    planMode.set(agent, false);
                    notes.push('plan mode off');
                }
                catch (error) {
                    notes.push(`plan mode not changed: ${describeError(error)}`);
                }
            }
            const teams = resolveService(ctx, agent, 'agentTeams');
            if (teams === undefined)
                notes.push('team service unavailable');
            else {
                try {
                    await teams.setEnabled(agent, false);
                    notes.push('team mode off');
                }
                catch (error) {
                    notes.push(`team mode not changed: ${describeError(error)}`);
                }
            }
            state.clear(agent);
            notes.push('ethos state cleared');
            if (previousMode === 'swarm') {
                notes.push('running subagents are not force-stopped (interrupt them from the Agents panel)');
            }
            return ok(`DSH Ethos cancelled: ${notes.join('; ')}.`);
        },
    });
    if (disposers.length !== EXPECTED_COMMANDS.length) {
        ctx.logger?.warn?.('dsh-ethos: registered %d commands, expected %d', disposers.length, EXPECTED_COMMANDS.length);
    }
    return () => {
        for (const dispose of disposers.reverse()) {
            try {
                dispose();
            }
            catch {
                // Best-effort unload.
            }
        }
    };
}
