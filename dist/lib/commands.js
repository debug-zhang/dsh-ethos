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
 * Only these arm a loop authority. `plan`, `execute`, `review`, and `remember`
 * are deliberately absent: the user surface is plan → execute / swarm /
 * autopilot, and review plus remember are passes the human drives one step at a
 * time rather than loops that keep running on their own. Adding a loop command
 * means adding its mode here; `recordedLoop` ignores any other value.
 */
const LOOP_MODES = Object.freeze(['autopilot', 'swarm']);
/**
 * Render a target command as the phrase that follows "before starting".
 *
 * `/ethos-swarm` reads as a noun and needs an article. The swarm goal refusal is
 * already pinned by a test, so this keeps that wording byte-identical rather
 * than renaming a message no acceptance criterion asks to change.
 */
function loopStartPhrase(target) {
    if (target === 'swarm')
        return 'a swarm';
    return target;
}
/**
 * The loop recorded in this Session's state file, if any.
 *
 * The record is read instead of `mode`: a pass command rewrites `mode` on every
 * run, so a mode-based gate forgets a running loop the moment another command
 * runs. Only a known `LOOP_MODES` value counts as a record — the field is never
 * written by anything else, and a hand-edited or future value must not be able
 * to wedge every session. `/ethos-cancel` drops the record with the state file.
 */
function recordedLoop(state, agent) {
    const authority = state.read(agent).loopAuthority;
    if (authority === null || typeof authority !== 'object')
        return null;
    // A hand-edited file can hold any JSON here; the runtime shape is checked
    // before the value is trusted, so no cast is needed to read it.
    const mode = String(authority.mode ?? '').trim();
    return LOOP_MODES.includes(mode) ? mode : null;
}
/**
 * Whether Team mode is still enabled for this Session.
 *
 * Team is a subagent-tree mode rather than a state field: `/ethos-swarm` enables
 * it and `/ethos-cancel` disables it. It is a second signal because a state file
 * can be lost, truncated, or hand-edited while the mode stays on. `teamOf`
 * already owns the "a missing service or a throwing read is unknown, not a
 * refusal" contract, so this gate does not re-implement the probe.
 */
function teamLoopEnabled(state, agent) {
    return state.teamOf(agent) === true;
}
/**
 * Refuse a command that would arm a second loop authority in this session.
 *
 * The invariant "one primary loop authority per Session" is already claimed by
 * the prompt and five skill/doc passages, but prose cannot observe another
 * command's arming. This is the only layer that can: it runs before the
 * follow-up turn is delivered and before the handler writes state, and it reads
 * the three records a loop leaves behind — the DSH goal, the `loopAuthority`
 * field this command plane writes, and Team mode.
 *
 * `target` is exempt from the goal branch, not from the record branch.
 * `/ethos-autopilot` keeps that exemption so `ensureGoal` can adopt, resume, or
 * replace a goal, but the exemption only decides anything while no loop is
 * recorded: once autopilot has written its own record, a second
 * `/ethos-autopilot` is refused like any other re-arm. That is the hole this
 * closes (a second `/ethos-swarm` used to pass every check it had), so do not
 * "restore" adopt by exempting autopilot from the record branch.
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
    const authority = recordedLoop(state, agent);
    if (authority !== null) {
        return fail(`The session already runs ${authority}; run /ethos-cancel before starting ${loopStartPhrase(target)}.`);
    }
    if (teamLoopEnabled(state, agent)) {
        // The cheapest way out is leaving Team in the Session panel; cancelling is
        // the heavier option because it also drops the goal and the recorded loop.
        return fail(`Team mode is still enabled; turn it off in the Session panel, or run /ethos-cancel before starting ${loopStartPhrase(target)}.`);
    }
    return null;
}
/**
 * Turn plan mode off before a command that writes files.
 *
 * `/ethos-plan` is the only command that turns plan mode on, and the approval
 * path (`exit_plan_mode`) runs inside the model turn rather than the command
 * plane. A write command therefore cannot assume the guard was released: it
 * releases it itself and says so. A failure is a refusal, because a command that
 * cannot turn the guard off must not start writing.
 */
function releasePlanMode(ctx, agent) {
    const planMode = resolveService(ctx, agent, 'planMode');
    if (planMode === undefined)
        return '';
    try {
        if (planMode.get(agent)?.active !== true)
            return '';
        planMode.set(agent, false);
        return 'Plan mode is off; the approved plan is the input for this run.';
    }
    catch (error) {
        return fail(`Plan mode is on and could not be turned off: ${describeError(error)}`);
    }
}
/** How long a recorded plan task stays adoptable by `/ethos-autopilot`. */
const PLAN_ADOPTION_WINDOW_MS = 24 * 60 * 60 * 1000;
/**
 * The plan task recorded by `/ethos-plan` in this session, if it is recent.
 *
 * The command plane owns this record, so adoption never trusts a file the model
 * can edit. A stale record is dropped rather than guessed at, and a user who
 * types a task always starts from the idea instead.
 */
function adoptablePlan(state, agent) {
    const current = state.read(agent);
    if (current.mode !== 'plan')
        return null;
    const task = String(current.task ?? '').trim();
    if (task === '')
        return null;
    const updatedAt = Number(current.updatedAt ?? 0);
    const age = Date.now() - updatedAt;
    if (!Number.isFinite(age) || age < 0 || age > PLAN_ADOPTION_WINDOW_MS)
        return null;
    return { task, ageMinutes: Math.round(age / 60000) };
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
        'Paths: /ethos-plan → /ethos-execute | /ethos-swarm | /ethos-autopilot; /ethos-swarm and /ethos-autopilot also start directly.',
        'Utilities: /ethos-setup, /ethos-remember, /ethos-review, /ethos-cancel. Health: /ethos doctor.',
    ].join('\n');
}
export function registerCommands(ctx, state) {
    const disposers = [];
    const register = (definition) => {
        disposers.push(ctx.commands.register(definition));
    };
    register({
        name: 'ethos',
        description: 'Show DSH Ethos status; /ethos doctor runs the health check',
        input: { hint: '[doctor]' },
        handler: ({ agent, rawInput }) => {
            const argument = taskText(rawInput).toLowerCase();
            if (argument === '')
                return ok(formatStatus(state, agent));
            if (argument !== 'doctor')
                return fail('Usage: /ethos or /ethos doctor');
            return runDoctor(ctx, state, agent).then(report => ({
                kind: report.ok ? 'success' : 'error',
                text: [...report.lines, '', report.ok ? 'PASS' : 'FAIL — repair the failing rows before relying on the preset.'].join('\n'),
            }));
        },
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
                    'Commit .ethos/memory.md, .ethos/wiki/, and .ethos/specs/ if you want shared project artifacts; keep state/, plans/, handoffs/, verification/, research/, and config.json local.',
                    'Optional: add one pointer line to AGENTS.md: "For multi-agent workflows, use dsh-ethos (/ethos)."',
                ].join('\n'));
            }
            catch (error) {
                return fail(`cannot create .ethos: ${describeError(error)}`);
            }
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
        description: 'Run end-to-end autonomy from an idea or an adopted approved plan',
        input: { hint: '<idea or plan>' },
        handler: ({ agent, rawInput }) => {
            const task = taskText(rawInput);
            const competing = refuseCompetingLoop(ctx, state, agent, 'autopilot');
            if (competing !== null)
                return competing;
            const goals = resolveService(ctx, agent, 'goals');
            let existingGoal;
            try {
                existingGoal = goals?.get(agent);
            }
            catch {
                // A goal read failure is reported as a warning by `ensureGoal`; autopilot
                // can still run in-session, so this check must not block the command.
                existingGoal = undefined;
            }
            // The gate already returned for any recorded loop, so an active goal here
            // means it was armed outside this autopilot. Adopting it would inherit an
            // objective the user did not ask for, so this refuses like before.
            if (existingGoal !== null && existingGoal !== undefined && existingGoal.phase === 'active') {
                return fail('The session already has an active goal; run /ethos-cancel before starting autopilot from a plan.');
            }
            const adopted = task === '' ? adoptablePlan(state, agent) : null;
            if (task === '' && adopted === null) {
                return fail('Usage: /ethos-autopilot <idea or task>, or run /ethos-plan first and then /ethos-autopilot.');
            }
            const planNote = releasePlanMode(ctx, agent);
            if (typeof planNote !== 'string')
                return planNote;
            const objective = adopted === null ? task : adopted.task;
            const { goal, warning } = ensureGoal(ctx, agent, objective);
            state.write(agent, {
                mode: 'autopilot',
                phase: adopted === null ? 'expansion' : 'execution',
                task: objective,
                goalId: goal?.id ?? null,
                loopAuthority: { mode: 'autopilot', task: objective, since: Date.now() },
            });
            const goalNote = goal === null
                ? `The goal could not be armed: ${warning ?? 'unknown reason'}. Continue in-session and report the limitation.`
                : `A durable DSH goal is active (${MAX_GOAL_ROUNDS} rounds max). One loop authority only: do not start another loop.`;
            const adoptNote = adopted === null
                ? ''
                : `Adopted the plan recorded by this session ${adopted.ageMinutes} minutes ago. Start at Phase 2 and skip Phase 0 and Phase 1; read the newest file under .ethos/plans/ for the plan detail.`;
            const note = [goalNote, adoptNote, planNote].filter(part => part !== '').join('\n\n');
            try {
                deliverFollowup(agent, skillInvocation('ethos-autopilot', 'ethos-autopilot', objective, note));
                if (adopted !== null) {
                    return ok(`DSH Ethos autopilot adopted the plan task "${truncate(objective)}" (${adopted.ageMinutes} minutes old) and starts at Phase 2.`);
                }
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
            const planNote = releasePlanMode(ctx, agent);
            if (typeof planNote !== 'string')
                return planNote;
            const teams = resolveService(ctx, agent, 'agentTeams');
            if (teams === undefined)
                return fail('Team service is unavailable in this profile.');
            try {
                await teams.setEnabled(agent, true);
            }
            catch (error) {
                return fail(`cannot enable Team mode: ${describeError(error)}`);
            }
            state.write(agent, {
                mode: 'swarm',
                phase: 'fanout',
                task,
                loopAuthority: { mode: 'swarm', task, since: Date.now() },
            });
            const leadNote = 'Team mode is on. You are the thin lead: capture the baseline, slice the work, create Team tasks with disjoint write scopes for write lanes and no write scope for audit lanes, spawn one worker per independent slice, up to 4 workers, and 1 verifier together, then end your turn. Workers inherit this session\'s model. Do not create a goal, another loop, or a plan. The verifier is independent and the author must not complete before PASS.';
            const note = [leadNote, planNote].filter(part => part !== '').join('\n\n');
            try {
                deliverFollowup(agent, skillInvocation('ethos-swarm', 'ethos-swarm', task, note));
                return ok('DSH Ethos swarm started. Team mode enabled; the lead will capture the baseline and spawn lanes plus a verifier.');
            }
            catch (error) {
                return fail(`swarm armed but the follow-up turn could not start: ${describeError(error)}`);
            }
        },
    });
    register({
        name: 'ethos-execute',
        description: 'Carry an approved task through to verified code with an evidence matrix',
        input: { hint: '<task>' },
        handler: ({ agent, rawInput }) => {
            const task = taskText(rawInput);
            const planNote = releasePlanMode(ctx, agent);
            if (typeof planNote !== 'string')
                return planNote;
            const current = state.read(agent);
            const kept = task === '' ? current.task : task;
            state.write(agent, { mode: 'execute', phase: 'build', task: kept });
            try {
                deliverFollowup(agent, skillInvocation('ethos-execute', 'ethos-execute', kept ?? '', planNote));
                return ok('DSH Ethos execute started. The evidence matrix is the exit condition.');
            }
            catch (error) {
                return fail(`execute armed but the follow-up turn could not start: ${describeError(error)}`);
            }
        },
    });
    register({
        name: 'ethos-review',
        description: 'Review a change on standards, intent, and simplification axes',
        input: { hint: '[target]' },
        handler: ({ agent, rawInput }) => {
            const task = taskText(rawInput);
            const current = state.read(agent);
            const kept = task === '' ? current.task : task;
            state.write(agent, { mode: 'review', phase: 'review', task: kept });
            try {
                deliverFollowup(agent, skillInvocation('ethos-review', 'ethos-review', kept ?? ''));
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
            // A pass command overwrites `mode`, so it is not the only evidence: the
            // loop record still names a swarm whose children may be running, and the
            // warning below must not depend on which command ran last.
            const previousLoop = recordedLoop(state, agent);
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
            // Deleting the state file is what drops the recorded loop authority: the
            // gate reads that record, and `clear` removes it in the same step that
            // drops mode, phase, task, and the goal id.
            state.clear(agent);
            notes.push('ethos state cleared');
            if (previousMode === 'swarm' || previousLoop === 'swarm') {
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
