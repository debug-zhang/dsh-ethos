# Security policy

## Supported versions

| Version | Supported |
|---|---|
| 0.1.x | Yes |

## Reporting a vulnerability

Report vulnerabilities privately through GitHub Security Advisories:

<https://github.com/debug-zhang/dsh-ethos/security/advisories/new>

Do not open a public issue, pull request, or discussion for a vulnerability.

Please include:

- The affected version and DSH version.
- The profile composition (`dsh --profile <name> --dump-config` with secrets removed).
- A minimal reproduction: the command or preset involved, and the observed behavior.
- Your assessment of impact.

## Scope

In scope:

- The host plugin, commands, presets, skills, and scripts in this repository.
- Behavior that lets a read-only role write files, escape a preset's tool boundary, or execute shell it should not have.
- Release or installation steps that could execute unintended code.

Out of scope:

- Vulnerabilities in DeepSeek Harness itself. Report those upstream.
- Vulnerabilities in third-party tools a user's profile composes.
- Social-engineering or denial-of-service reports without a concrete impact path in this repository.

## Disclosure

We aim to acknowledge a report within seven days. Once a fix ships, we publish an advisory that credits the reporter unless anonymity is requested.
