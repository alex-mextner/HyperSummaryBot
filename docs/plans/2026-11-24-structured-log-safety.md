# Structured operational log safety

Refs #54.

## Contract

Service output is JSON by default, including when NODE_ENV is absent. Pino keeps numeric level, time, pid, hostname, module bindings and request correlation; base fields identify service, environment and optional BUILD_SHA version. LOG_LEVEL remains the explicit override. Test mode remains silent unless overridden.

A final Pino stream hook sanitizes serialized records after bindings, mixins, formatting and error serialization. It masks configured credentials, common token formats, authorization/cookie fields, sensitive URL parameters and nested credential fields. Operational request bodies and message/prompt payload fields are removed while error type, message, stack, cause, provider status and ordinary diagnostic context remain. A sanitization failure emits a safe structured marker and never re-emits the raw line. The same small policy is used by the other bots; no new logging framework is introduced.

Retention belongs to the host's shared bot-log-retention service. This change keeps stdout as the sole application logging transport so journald collection and common archival can retain complete records.

## Work and verification

- [x] Reproduce credential exposure and missing-NODE_ENV formatting with synthetic emitted-line tests.
- [x] Add final-boundary redaction, stable metadata and explicit JSON defaults.
- [x] Cover child bindings, mixins, nested errors, encoded URLs, format arguments, configured secret variants, safe failures and preserved context.
- [x] Run bounded single-file tests and changed-file formatting/lint checks.
- [ ] Complete independent correctness, consistency and quality review.
- [ ] Run full hosted CI on the final head and ship through the normal gates.
- [ ] Verify the deployed revision and live journal schema using aggregate counts without exporting message contents.
