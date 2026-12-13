/**
 * Human command surface.
 *
 * Commands run in the command plane, not as model messages. Each workflow
 * command records the intended mode and then hands one ordinary user message
 * to the live Agent so the model loads the matching skill and starts a turn.
 */
import { EXPECTED_COMMANDS, auditSwarmComposition, runDoctor } from "./doctor.js";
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
 * Only these refuse a second loop. `plan`, `review`, and `remember`
 * are deliberately absent: the user surface is plan → swarm / autopilot, and
 * review plus remember are passes the human drives one step at a
 * time rather than loops that keep running on their own.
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
/**
 * Render the outcome of `planMode.set(agent, true)`.
 *
 * DSH 0.3.0-rc.1 reports four outcomes: `committed` (logged now), `queued`
 * (applied at the next accepted in-turn pre-step), `cancelled` (an opposite
 * pending selection was cleared and the logged state already matches), and
 * `noop` (the requested state was already selected — possibly still pending).
 * Only `queued` is described as waiting; `noop` stays neutral because the state
 * may be pending rather than logged, so a host that returns an unknown value is
 * described generically rather than mislabelled.
 */
function planModeNote(result) {
    switch (result) {
        case 'committed':
            return 'Plan mode is on. Do not edit files until the user approves the plan.';
        case 'queued':
            return 'Plan mode is queued for the next accepted step. Do not edit files until approval.';
        case 'cancelled':
            return 'A pending plan-mode exit was cancelled; plan mode stays on. Do not edit files until the user approves the plan.';
        case 'noop':
            return 'Plan mode is already selected; no change was needed. Do not edit files until the user approves the plan.';
        default:
            return 'Plan mode was selected. Do not edit files until the user approves the plan.';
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
        'Paths: /ethos-plan → /ethos-swarm | /ethos-autopilot; /ethos-swarm and /ethos-autopilot also start directly.',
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
            let planNote = 'The planMode service is unavailable in this composition; no write protection and no exit_plan_mode gate are active. Follow the skill read-only rules manually.';
            let started = false;
            try {
                if (planMode !== undefined) {
                    const result = planMode.set(agent, true);
                    started = true;
                    planNote = planModeNote(result);
                }
            }
            catch (error) {
                planNote = `Plan mode could not be selected: ${describeError(error)}`;
            }
            state.write(agent, { mode: 'plan', phase: 'planning', task: task === '' ? null : task });
            try {
                deliverFollowup(agent, skillInvocation('ethos-plan', 'ethos-plan', task, planNote));
                // A degraded start must not read like a success: the skill still runs
                // read-only, but the plan-mode guard and the exit_plan_mode gate are real
                // promises this composition cannot keep.
                if (!started)
                    return fail(`DSH Ethos plan started without plan mode. ${planNote}`);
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
            if (existingGoal !== null && existingGoal !== undefined && existingGoal.phase === 'active'
                && state.read(agent).mode !== 'autopilot') {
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
            // A readable main preset with a disabled worker row cannot spawn a lane
            // at all, so refuse before any side effect. A missing row is only a WARN:
            // a renamed row cannot be distinguished from an absent one, and the lane
            // handshake is the final check. This gate must not kill a profile it
            // cannot observe fully.
            const composition = await auditSwarmComposition(ctx);
            if (composition.status === 'FAIL') {
                return fail('/ethos-swarm cannot verify lane roles: the ethos preset has a disabled @deepseek-ai/dsh-tool-subagent row; repair the profile or reinstall dsh-ethos.');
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
            state.write(agent, { mode: 'swarm', phase: 'fanout', task });
            const leadNote = [
                'Team mode is on. You are the thin lead: write .ethos/verification/swarm-acceptance.md before you spawn and keep .ethos/verification/swarm-run.md as the run ledger, one row per task/owner/status/verdict/evidence,',
                'slice the work with disjoint write scopes for write lanes and no write scope for audit lanes, and give every task its exact acceptance command plus a START FROM anchor,',
                'spawn one worker per independent slice, up to 4 workers, and 1 verifier together, then keep the turn open until the verdict exists: in single-lane mode call `wait_agent` for the verifier, and in multi-lane mode end the turn only after the lanes report back,',
                'the verifier writes verdict-task-<N>-round-<R>.md and is independent; no lane calls complete, and the Lead completes each task only after its PASS verdict,',
                'run the liveness sweep with team_task_list and list_agents before integration, and do not send a final answer before the verdict artifact and `.ethos/handoffs/swarm-final.md` exist; a run whose turn ended early has no closeout and is not done.',
                'Workers inherit this session\'s model. Do not create a goal, another loop, or a plan.',
            ].join(' ');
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
