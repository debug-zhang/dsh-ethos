# Changelog

## 0.1.2

- Fix: command follow-ups now carry an explicit `role: "user"`. Without it the DeepSeek Messages adapter crashed inside its request serializer before any HTTP call, so every workflow command (`/ethos-plan`, `/ethos-execute`, `/ethos-review`, `/ethos-verify`, `/ethos-team`, `/ethos-autopilot`, `/ethos-ralph`, `/ethos-ralplan`, `/ethos-interview`, `/ethos-remember`) failed with a misleading `TRANSPORT` error that retries could never recover.
- Test: assert the delivered follow-up message matches the DSH user-message contract.

## 0.1.1

- Fix: resolve preset-isolated services through the Agent context, so `/ethos-plan`, `/ethos-cancel`, and the `ethos:state` context see the Session's `planMode` instance instead of the host-level absence.
- Document Standard-preset compatibility and the exact gaps versus the DSH Ethos preset.

## 0.1.0

- Initial release.
- 22 `ethos-*` skills covering plan, execute, review, verify, autopilot, ralph, ralplan, deep-interview, team, memory, and engineering discipline.
- 14 `/ethos-*` commands.
- 6 agent presets: `ethos`, `ethos-explore`, `ethos-plan`, `ethos-exec`, `ethos-review`, `ethos-verify`.
- Host plugin with runtime skill registration, command surface, per-session state, doctor, and prompt context.
- `.ethos/` artifact workspace for plans, handoffs, specs, verification, research, memory, and wiki.
- Build-free, dependency-free GitHub installation for DSH `0.2.2-rc.5`.
