# Security review

Reviewed against selected controls from the OWASP Application Security Verification Standard (ASVS) 5.0.0 and OWASP Top 10:2025. This is a source review plus local API integration coverage, not a certification or an external penetration test.

## Controls present

- API writes require JSON, reject oversized request bodies, validate case IDs and puzzle orders on the server, and use parameterized SQLite statements.
- Daily rewards are issued only after the server matches the submitted event order against that day's server-side solution. Duplicate claims are rejected.
- Account passwords and email verification codes are salted before storage. Verification codes expire and have a limited number of attempts.
- Login, registration, resend, and verification endpoints have in-memory IP rate limits. Resend requests also have per-address cooldowns.
- Session identifiers are generated from cryptographically secure random bytes; only their SHA-256 digests are stored. Session cookies are HttpOnly and SameSite=Strict, and include Secure in production.
- Responses include CSP, anti-framing, MIME-sniffing, referrer, permissions, and cross-origin resource headers.
- The browser preview's inline JavaScript was moved to a same-origin module so the CSP can disallow inline scripts.

## Limits before any public deployment

- The account server deliberately binds to loopback. A public deployment needs a reviewed hosting and TLS/reverse-proxy setup before it is exposed to users.
- Rate-limit state is in memory and keyed to the direct peer address. A public, multi-instance deployment needs a shared limiter and trusted proxy configuration.
- Inline styles remain enabled in CSP because the current UI sets visual state through style attributes. The style policy can be tightened after those uses are refactored.
- Add security event logging, account recovery, MFA, backup protection, and deployment-specific secret management before treating this as a production account service.
- The npm package registry was unreachable in this environment, so the React production build and dependency audit could not be completed here. Re-run `npm install`, `npm run build`, and `npm audit` in a network-enabled environment.

## Local verification

`npm test` runs a temporary-database API integration test for account creation, email verification, session flags, tutorial gating, incorrect and correct daily puzzle submissions, reward issuance, and duplicate-claim rejection.
