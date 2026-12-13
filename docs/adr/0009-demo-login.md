# ADR-0009: Demo login for organisations and the admin

Status: accepted (13 December 2026)

## Context

The web app signs transactions with dev keys on a local chain (SPEC.md §6.4). Until now an "act as" list on `/submit` let anyone pick any organisation, and `/review` and `/admin` signed as the review desk and the admin without asking who the user was. For the demo the team wanted organisations and the admin to log in, so each one sees only what it may do.

## Decision

- `/login`: choose the consortium admin or a demo organisation from `config/orgs.dev.json`, and enter the demo password (`DEMO_PASSWORD` in `.env`). Every account uses the same password. The consistency checker is a service, not a person, so it has no login.
- A successful login sets a cookie holding the account key and an expiry time (8 hours), signed with HMAC-SHA256 using `SESSION_SECRET`. The cookie is `HttpOnly` and `SameSite=Lax`, and `Secure` on HTTPS. There is no session store. Node's `crypto` does the work, so no new dependency.
- Search, vehicle histories and document checks need no login. `/review` is only for the review desk and `/admin` only for the admin; anyone else gets a note to log in, and the header shows those links only to them. The API routes also check the login on the server before signing: organisations with a submitting role submit records (mirrors AC2), reviewers resolve flags (AC3), the admin manages organisations and pauses (AC4). The contract still enforces every rule; the web check only stops a request that would revert.
- Login exists only on a local chain (31337, 1337), like dev-key signing. Elsewhere `/login` says it is not available.

## Alternatives

- A random password per account, written to a git-ignored file like the baseline's API keys: closer to a real system, but more to explain and to look up during the demo.
- No password, just a "log in as" switch: no better than the old list.
- A browser wallet (Sign-In with Ethereum): how a real deployment would work, but it needs wagmi and a wallet per presenter, and the server would no longer sign.
- An authentication library (Auth.js): a new dependency for what fits in about 50 lines.

## Consequences

- Anyone who knows the demo password can act as any account. This is a gate for the demo, not authentication per organisation.
- No rate limit or lockout on wrong passwords; acceptable on a local machine, not on a server.
- Changing `SESSION_SECRET` logs everyone out. A cookie cannot be revoked before it expires.
- In a real deployment each organisation signs with its own wallet or HSM and never logs in to this server.
