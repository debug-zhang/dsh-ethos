/**
 * Minimal host contract for the DSH plugin surface this bundle uses.
 *
 * DSH ships no published type declarations for the dynamic Cordis context, so
 * this file declares only the members dsh-ethos actually touches. It is a
 * deliberate, narrow model: every optional member is optional because the host
 * may legitimately omit it, and service lookups stay untyped at the boundary.
 *
 * This module is type-only: it emits no runtime export.
 */
export {};
