/**
 * Message helpers for commands.
 *
 * A command handler runs in the human command plane and does not create a
 * model turn by itself. To make `/ethos-*` actually start work, the handler
 * hands one ordinary user message to the live Agent's follow-up inbox.
 */
import { randomUUID } from 'node:crypto';
/** Build one immutable user-role message accepted by Agent#followup. */
export function createUserMessage(text) {
    const part = { type: 'text', text: String(text) };
    const message = {
        id: randomUUID(),
        role: 'user',
        content: Object.freeze([Object.freeze(part)]),
        source: Object.freeze({ kind: 'user' }),
    };
    return Object.freeze(message);
}
/** Deliver a follow-up turn, surfacing a useful error when the hook is unavailable. */
export function deliverFollowup(agent, text) {
    if (agent === undefined || agent === null || typeof agent.followup !== 'function') {
        throw new Error('this Agent does not expose followup(); start the command from an interactive Session');
    }
    agent.followup(createUserMessage(text));
}
