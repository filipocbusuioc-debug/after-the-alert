import { createServer } from 'node:http'
import { createReadStream, existsSync, mkdirSync } from 'node:fs'
import { extname, join, normalize } from 'node:path'
import { randomBytes, randomInt, scryptSync, timingSafeEqual, createHash } from 'node:crypto'
import { DatabaseSync } from 'node:sqlite'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('.', import.meta.url))
const dataDir = join(root, 'data')
mkdirSync(dataDir, { recursive: true })
const db = new DatabaseSync(join(dataDir, 'after-the-alert.sqlite'))
db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY,
    display_name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    password_salt TEXT NOT NULL,
    verified INTEGER NOT NULL DEFAULT 0,
    tutorial_completed INTEGER NOT NULL DEFAULT 0,
    credits INTEGER NOT NULL DEFAULT 40,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE TABLE IF NOT EXISTS verification_codes (
    email TEXT PRIMARY KEY,
    code_hash TEXT NOT NULL,
    code_salt TEXT NOT NULL,
    expires_at INTEGER NOT NULL,
    attempts INTEGER NOT NULL DEFAULT 0,
    last_sent_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS sessions (
    token_hash TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS mission_claims (
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    mission_id TEXT NOT NULL,
    claimed_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (user_id, mission_id)
  );
  CREATE TABLE IF NOT EXISTS daily_streaks (
    user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    streak_count INTEGER NOT NULL DEFAULT 0 CHECK (streak_count BETWEEN 1 AND 7),
    last_claim_date TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS progress (
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    case_id TEXT NOT NULL,
    completed INTEGER NOT NULL DEFAULT 0,
    report_json TEXT,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (user_id, case_id)
  );
  CREATE TABLE IF NOT EXISTS hint_redemptions (
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    case_id TEXT NOT NULL,
    redeemed_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (user_id, case_id)
  );
  CREATE TABLE IF NOT EXISTS puzzle_attempts (
    id INTEGER PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    case_id TEXT NOT NULL,
    difficulty TEXT NOT NULL CHECK (difficulty IN ('intro','standard','advanced')),
    duration_seconds INTEGER NOT NULL,
    completed_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE TABLE IF NOT EXISTS dev_mailbox (
    id INTEGER PRIMARY KEY,
    email TEXT NOT NULL,
    subject TEXT NOT NULL,
    body TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
`)
const userColumns = new Set(db.prepare('PRAGMA table_info(users)').all().map((column) => column.name))
if (!userColumns.has('tutorial_completed')) db.exec('ALTER TABLE users ADD COLUMN tutorial_completed INTEGER NOT NULL DEFAULT 0')

const mime = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml' }
const securityHeaders = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'no-referrer',
  'X-Permitted-Cross-Domain-Policies': 'none',
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
  'Cross-Origin-Resource-Policy': 'same-origin',
  'Content-Security-Policy': "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com data:; img-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'; form-action 'self'",
}
const json = (response, status, data, extraHeaders = {}) => {
  response.writeHead(status, { ...securityHeaders, 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...extraHeaders })
  response.end(JSON.stringify(data))
}
const hash = (value, salt) => scryptSync(value, salt, 64).toString('hex')
const digest = (value) => createHash('sha256').update(value).digest('hex')
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const now = () => Date.now()
const localDevelopment = process.env.DEV_EMAIL_MODE === '1' || process.env.NODE_ENV !== 'production'
const rateWindows = new Map()
function rateLimited(request, pathname) {
  const policies = {
    '/api/login': [10, 15 * 60_000],
    '/api/register': [5, 60 * 60_000],
    '/api/resend-code': [5, 60 * 60_000],
    '/api/verify': [15, 15 * 60_000],
  }
  const policy = policies[pathname]
  if (!policy) return false
  const key = `${request.socket.remoteAddress ?? 'unknown'}:${pathname}`
  const time = now()
  let window = rateWindows.get(key)
  if (!window || time >= window.until) window = { count: 0, until: time + policy[1] }
  window.count += 1
  rateWindows.set(key, window)
  if (rateWindows.size > 1_000) for (const [entry, value] of rateWindows) if (time >= value.until) rateWindows.delete(entry)
  return window.count > policy[0]
}
const caseDifficulties = { '01': 'standard', '02': 'intro', '03': 'advanced', '04': 'advanced' }
const streakRewards = [100,150,200,250,300,400,500]
const dailyChallenges = [
  { id: 'approval-chain', title: 'Trace the access change', prompt: 'Order the records from the first request to the permission taking effect. Follow the request and approval IDs to connect them.', tiles: [
    { id: 'role-live', title: 'Archive role activated', detail: 'approval_ref=AP-771 · principal=archive-bot' },
    { id: 'request-opened', title: 'Access request opened', detail: 'request_id=CH-204 · scope=archive.read' },
    { id: 'approval-recorded', title: 'Approval recorded', detail: 'request_ref=CH-204 · approval_id=AP-771' },
  ], solution: ['request-opened','approval-recorded','role-live'] },
  { id: 'phish-session', title: 'Rebuild the suspicious session', prompt: 'Put these events in causal order. Match the message ID to the click, then the session ID to the block.', tiles: [
    { id: 'session-blocked', title: 'Session blocked', detail: 'session_ref=S-12 · control=MFA review' },
    { id: 'link-clicked', title: 'Link opened', detail: 'message_ref=MAIL-27 · session_id=S-12' },
    { id: 'message-delivered', title: 'Message delivered', detail: 'message_id=MAIL-27 · recipient=staff' },
  ], solution: ['message-delivered','link-clicked','session-blocked'] },
  { id: 'backup-policy', title: 'Follow the backup change', prompt: 'Reconstruct the chain that led to a missing replica. Use the policy and run references to order the records.', tiles: [
    { id: 'replica-removed', title: 'Replica copy removed', detail: 'run_ref=JOB-09 · archive=research-2024' },
    { id: 'cleanup-ran', title: 'Cleanup job executed', detail: 'policy_ref=RET-88 · run_id=JOB-09' },
    { id: 'exception-added', title: 'Retention exception added', detail: 'policy_id=RET-88 · scope=research-2024' },
  ], solution: ['exception-added','cleanup-ran','replica-removed'] },
  { id: 'service-recovery', title: 'Reconstruct the service outage', prompt: 'Order the change and health records using their shared certificate and incident references.', tiles: [
    { id: 'service-restored', title: 'Service restored', detail: 'incident_ref=INC-42 · probe=healthy' },
    { id: 'probe-failed', title: 'Gateway probe failed', detail: 'certificate_ref=CERT-6 · incident_id=INC-42' },
    { id: 'certificate-rotated', title: 'Certificate rotated', detail: 'change_id=CHG-6 · certificate_id=CERT-6' },
  ], solution: ['certificate-rotated','probe-failed','service-restored'] },
]
const utcDate = () => {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: 'Europe/Bucharest', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date()).map((part) => [part.type, part.value]))
  return `${parts.year}-${parts.month}-${parts.day}`
}
function dailyChallengeFor(date) {
  const dayNumber = Math.floor(Date.parse(`${date}T00:00:00Z`) / 86_400_000)
  return dailyChallenges[((dayNumber % dailyChallenges.length) + dailyChallenges.length) % dailyChallenges.length]
}

function sessionToken(request) {
  const cookie = request.headers.cookie ?? ''
  return cookie.split(';').map((part) => part.trim()).find((part) => part.startsWith('ata_session='))?.slice('ata_session='.length) ?? null
}

function sessionUser(request) {
  const token = sessionToken(request)
  if (!token) return null
  return db.prepare('SELECT users.id,users.display_name,users.email,users.credits,users.tutorial_completed,users.created_at FROM sessions JOIN users ON users.id=sessions.user_id WHERE sessions.token_hash=? AND sessions.expires_at>? AND users.verified=1').get(digest(token), now()) ?? null
}

function profileFor(user) {
  const day = utcDate()
  const completedMissions = db.prepare('SELECT mission_id FROM mission_claims WHERE user_id=? AND mission_id LIKE ?').all(user.id, `${day}:%`).map((row) => row.mission_id.split(':')[1])
  const hints = db.prepare('SELECT case_id FROM hint_redemptions WHERE user_id=?').all(user.id).map((row) => row.case_id)
  const streak = db.prepare('SELECT streak_count,last_claim_date FROM daily_streaks WHERE user_id=?').get(user.id) ?? null
  const yesterday = new Date(Date.parse(`${day}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10)
  const claimedToday = streak?.last_claim_date === day
  const streakIsActive = claimedToday || streak?.last_claim_date === yesterday
  const currentStreak = streakIsActive ? streak.streak_count : 0
  const nextStreakDay = claimedToday ? streak.streak_count : streak?.last_claim_date === yesterday ? Math.min(7, streak.streak_count + 1) : 1
  const dailyChallenge = dailyChallengeFor(day)
  const dailyQuestInfo = { id: dailyChallenge.id, title: dailyChallenge.title, prompt: dailyChallenge.prompt, tiles: dailyChallenge.tiles }
  const attempts = db.prepare('SELECT difficulty,duration_seconds FROM puzzle_attempts WHERE user_id=?').all(user.id)
  const byDifficulty = Object.fromEntries(['intro','standard','advanced'].map((difficulty) => {
    const times = attempts.filter((attempt) => attempt.difficulty === difficulty).map((attempt) => attempt.duration_seconds)
    return [difficulty, { completed: times.length, averageSeconds: times.length ? Math.round(times.reduce((sum, seconds) => sum + seconds, 0) / times.length) : null }]
  }))
  const createdAt = new Date(`${user.created_at.replace(' ', 'T')}Z`).toISOString()
  return {
    displayName: user.display_name, email: user.email, credits: user.credits,
    completedMissions, hints, tutorialCompleted: Boolean(user.tutorial_completed), createdAt,
    statistics: { puzzlesCompleted: attempts.length, byDifficulty },
    dailyQuest: { ...dailyQuestInfo, claimedToday, currentStreak, streakDay: nextStreakDay, reward: streakRewards[nextStreakDay - 1], claimedReward: claimedToday ? streakRewards[streak.streak_count - 1] : null, streakRewards },
  }
}

async function deliverEmail(email, code) {
  const subject = 'Your After the Alert verification code'
  const body = `Your verification code is ${code}. It expires in 15 minutes. If you did not request this account, ignore this email.`
  if (process.env.RESEND_API_KEY && process.env.EMAIL_FROM) {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST', headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: process.env.EMAIL_FROM, to: [email], subject, text: body }),
    })
    if (!response.ok) throw new Error(`Email provider rejected the request (${response.status}).`)
    return 'sent'
  }
  if (localDevelopment) {
    db.prepare('INSERT INTO dev_mailbox(email,subject,body) VALUES(?,?,?)').run(email, subject, body)
    return 'dev'
  }
  throw new Error('Email delivery is not configured. Set RESEND_API_KEY and EMAIL_FROM, or enable DEV_EMAIL_MODE for local development.')
}

async function handleApi(request, response, pathname) {
  if (pathname === '/api/logout' && request.method === 'POST') {
    const token = sessionToken(request)
    if (token) db.prepare('DELETE FROM sessions WHERE token_hash=?').run(digest(token))
    return json(response, 200, { message: 'You are signed out.' }, { 'Set-Cookie': 'ata_session=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0' })
  }
  if (pathname === '/api/profile' && request.method === 'GET') {
    const user = sessionUser(request)
    if (!user) return json(response, 401, { message: 'Sign in to load your saved profile.' })
    return json(response, 200, { profile: profileFor(user) })
  }
  if (request.method !== 'POST') return json(response, 405, { message: 'Method not allowed.' })
  if (pathname !== '/api/logout' && !/^application\/json(?:\s*;|$)/i.test(request.headers['content-type'] ?? '')) return json(response, 415, { message: 'Send API requests as application/json.' })
  if (rateLimited(request, pathname)) return json(response, 429, { message: 'Too many requests. Wait before trying again.' })
  let body = ''
  for await (const chunk of request) { body += chunk; if (body.length > 16_000) return json(response, 413, { message: 'Request too large.' }) }
  let input
  try { input = JSON.parse(body || '{}') } catch { return json(response, 400, { message: 'Invalid JSON request.' }) }
  const email = String(input.email ?? '').trim().toLowerCase()

  if (pathname === '/api/progress/complete') {
    const user = sessionUser(request)
    if (!user) return json(response, 401, { message: 'Sign in to save puzzle statistics.' })
    if (!user.tutorial_completed) return json(response, 403, { message: 'Complete the tutorial before saving puzzle statistics.' })
    const caseId = String(input.caseId ?? '')
    const durationSeconds = Math.floor(Number(input.durationSeconds))
    const difficulty = caseDifficulties[caseId]
    if (!difficulty || !Number.isFinite(durationSeconds) || durationSeconds < 1 || durationSeconds > 86_400) return json(response, 400, { message: 'Puzzle completion data is invalid.' })
    db.prepare('INSERT INTO puzzle_attempts(user_id,case_id,difficulty,duration_seconds) VALUES(?,?,?,?)').run(user.id, caseId, difficulty, durationSeconds)
    db.prepare('INSERT INTO progress(user_id,case_id,completed,report_json,updated_at) VALUES(?,?,1,?,CURRENT_TIMESTAMP) ON CONFLICT(user_id,case_id) DO UPDATE SET completed=1,report_json=excluded.report_json,updated_at=CURRENT_TIMESTAMP').run(user.id, caseId, JSON.stringify({ durationSeconds }))
    return json(response, 200, { message: 'Puzzle completion saved.', profile: profileFor(user) })
  }

  if (pathname === '/api/daily/claim') {
    const user = sessionUser(request)
    if (!user) return json(response, 401, { message: 'Sign in to claim the daily Cybercoin reward.' })
    if (!user.tutorial_completed) return json(response, 403, { message: 'Complete the tutorial before starting daily quests.' })
    const day = utcDate()
    const challenge = dailyChallengeFor(day)
    if (String(input.questId ?? '') !== challenge.id) return json(response, 400, { message: 'This daily quest has changed. Refresh the page and try today’s quest.' })
    const submittedOrder = input.solution
    if (!Array.isArray(submittedOrder) || submittedOrder.length !== challenge.solution.length || submittedOrder.some((id) => typeof id !== 'string') || submittedOrder.some((id, index) => id !== challenge.solution[index])) return json(response, 400, { message: 'That event chain is not quite right. Check the shared IDs, reorder the records, and try again.' })
    const previous = db.prepare('SELECT streak_count,last_claim_date FROM daily_streaks WHERE user_id=?').get(user.id)
    if (previous?.last_claim_date === day) return json(response, 409, { message: 'Today’s Cybercoin reward has already been claimed.' })
    const yesterday = new Date(Date.parse(`${day}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10)
    const streakDay = previous?.last_claim_date === yesterday ? Math.min(7, previous.streak_count + 1) : 1
    const reward = streakRewards[streakDay - 1]
    db.prepare('INSERT INTO daily_streaks(user_id,streak_count,last_claim_date) VALUES(?,?,?) ON CONFLICT(user_id) DO UPDATE SET streak_count=excluded.streak_count,last_claim_date=excluded.last_claim_date').run(user.id, streakDay, day)
    db.prepare('UPDATE users SET credits=credits+? WHERE id=?').run(reward, user.id)
    const updatedUser = db.prepare('SELECT id,display_name,email,credits,tutorial_completed,created_at FROM users WHERE id=?').get(user.id)
    return json(response, 200, { message: `Daily quest complete. +${reward} Cybercoins · day ${streakDay}/7.`, reward, profile: profileFor(updatedUser) })
  }

  if (pathname === '/api/register') {
    const displayName = String(input.displayName ?? '').trim()
    const password = String(input.password ?? '')
    if (displayName.length < 2 || displayName.length > 60) return json(response, 400, { message: 'Enter a display name between 2 and 60 characters.' })
    if (!emailPattern.test(email) || email.length > 254) return json(response, 400, { message: 'Enter a valid email address.' })
    if (password.length < 10 || password.length > 200) return json(response, 400, { message: 'Use a password between 10 and 200 characters.' })
    const existing = db.prepare('SELECT id,verified FROM users WHERE email=?').get(email)
    if (existing?.verified) return json(response, 409, { message: 'An account already uses this email. Sign in instead.' })
    const salt = randomBytes(16).toString('hex')
    if (existing) db.prepare('DELETE FROM users WHERE id=?').run(existing.id)
    db.prepare('INSERT INTO users(display_name,email,password_hash,password_salt) VALUES(?,?,?,?)').run(displayName, email, hash(password, salt), salt)
    return createAndDeliverCode(email, response)
  }

  if (pathname === '/api/resend-code') return createAndDeliverCode(email, response)

  if (pathname === '/api/hints/redeem') {
    const user = sessionUser(request)
    if (!user) return json(response, 401, { message: 'Sign in to save hint purchases to your account.' })
    if (!user.tutorial_completed) return json(response, 403, { message: 'Complete the tutorial before redeeming hints.' })
    const caseId = String(input.caseId ?? '')
    if (!['01','02','03','04'].includes(caseId) || Number(input.cost) !== 1000) return json(response, 400, { message: 'Hints cost 1,000 Cybercoins.' })
    try {
      db.prepare('INSERT INTO hint_redemptions(user_id,case_id) VALUES(?,?)').run(user.id, caseId)
      const result = db.prepare('UPDATE users SET credits=credits-1000 WHERE id=? AND credits>=1000').run(user.id)
      if (result.changes !== 1) { db.prepare('DELETE FROM hint_redemptions WHERE user_id=? AND case_id=?').run(user.id, caseId); return json(response, 400, { message: 'You need 1,000 Cybercoins to unlock this hint.' }) }
      const profile = db.prepare('SELECT credits FROM users WHERE id=?').get(user.id)
      return json(response, 200, { credits: profile.credits, message: 'Hint unlocked and saved to your account.' })
    } catch { return json(response, 409, { message: 'This account has already unlocked the hint for this case.' }) }
  }

  if (pathname === '/api/verify') {
    const code = String(input.code ?? '').trim()
    if (!emailPattern.test(email) || !/^\d{6}$/.test(code)) return json(response, 400, { message: 'Enter the email address and its 6-digit code.' })
    const record = db.prepare('SELECT * FROM verification_codes WHERE email=?').get(email)
    if (!record || record.expires_at < now()) return json(response, 400, { message: 'That code has expired. Request a new one.' })
    if (record.attempts >= 5) return json(response, 429, { message: 'Too many attempts. Request a new verification code.' })
    const submitted = Buffer.from(hash(code, record.code_salt), 'hex')
    const expected = Buffer.from(record.code_hash, 'hex')
    if (submitted.length !== expected.length || !timingSafeEqual(submitted, expected)) {
      db.prepare('UPDATE verification_codes SET attempts=attempts+1 WHERE email=?').run(email)
      return json(response, 400, { message: 'That code does not match. Check the email and try again.' })
    }
    db.prepare('UPDATE users SET verified=1 WHERE email=?').run(email)
    db.prepare('DELETE FROM verification_codes WHERE email=?').run(email)
    if (localDevelopment) db.prepare('DELETE FROM dev_mailbox WHERE email=?').run(email)
    return json(response, 200, { message: 'Email verified. You can now sign in.' })
  }

  if (pathname === '/api/tutorial/complete') {
    const user = sessionUser(request)
    if (!user) return json(response, 401, { message: 'Sign in to save tutorial progress.' })
    db.prepare('UPDATE users SET tutorial_completed=1 WHERE id=?').run(user.id)
    return json(response, 200, { message: 'Tutorial complete. Investigation unlocked.' })
  }

  if (pathname === '/api/login') {
    const password = String(input.password ?? '')
    if (!password || password.length > 200) return json(response, 401, { message: 'Email or password is incorrect.' })
    const user = db.prepare('SELECT * FROM users WHERE email=?').get(email)
    if (!user || !timingSafeEqual(Buffer.from(hash(password, user.password_salt), 'hex'), Buffer.from(user.password_hash, 'hex'))) return json(response, 401, { message: 'Email or password is incorrect.' })
    if (!user.verified) return json(response, 403, { message: 'Verify your email before signing in.' })
    const token = randomBytes(32).toString('base64url')
    db.prepare('INSERT INTO sessions(token_hash,user_id,expires_at) VALUES(?,?,?)').run(digest(token), user.id, now() + 30 * 24 * 60 * 60 * 1000)
    const secureCookie = process.env.NODE_ENV === 'production' ? '; Secure' : ''
    return json(response, 200, { message: `Welcome back, ${user.display_name}.`, profile: profileFor(user) }, { 'Set-Cookie': `ata_session=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=2592000${secureCookie}` })
  }
  return json(response, 404, { message: 'API route not found.' })
}

async function createAndDeliverCode(email, response) {
  if (!emailPattern.test(email) || email.length > 254) return json(response, 400, { message: 'Enter a valid email address.' })
  const user = db.prepare('SELECT id,verified FROM users WHERE email=?').get(email)
  if (!user) return json(response, 404, { message: 'Create an account before requesting a code.' })
  if (user.verified) return json(response, 409, { message: 'This email is already verified. Sign in instead.' })
  const previous = db.prepare('SELECT last_sent_at FROM verification_codes WHERE email=?').get(email)
  if (previous && now() - previous.last_sent_at < 60_000) return json(response, 429, { message: 'Wait one minute before requesting another code.' })
  const code = String(randomInt(0, 1_000_000)).padStart(6, '0')
  const salt = randomBytes(16).toString('hex')
  db.prepare('INSERT INTO verification_codes(email,code_hash,code_salt,expires_at,attempts,last_sent_at) VALUES(?,?,?,?,0,?) ON CONFLICT(email) DO UPDATE SET code_hash=excluded.code_hash,code_salt=excluded.code_salt,expires_at=excluded.expires_at,attempts=0,last_sent_at=excluded.last_sent_at').run(email, hash(code, salt), salt, now() + 15 * 60_000, now())
  try {
    const delivery = await deliverEmail(email, code)
    return json(response, 200, { message: delivery === 'dev' ? 'Verification email placed in the local development mailbox.' : 'Verification code sent. Check your inbox.' })
  } catch (error) {
    return json(response, 503, { message: error.message })
  }
}

const server = createServer(async (request, response) => {
  let url
  try { url = new URL(request.url ?? '/', 'http://127.0.0.1') } catch { response.writeHead(400); response.end(); return }
  if (url.pathname.startsWith('/api/')) {
    if (url.pathname === '/api/dev-inbox' && localDevelopment) {
      const address = String(url.searchParams.get('email') ?? '').toLowerCase()
      const mail = db.prepare('SELECT subject,body,created_at FROM dev_mailbox WHERE email=? ORDER BY id DESC LIMIT 1').get(address)
      return json(response, mail ? 200 : 404, mail ?? { message: 'No local email found.' })
    }
    try { return await handleApi(request, response, url.pathname) } catch (error) { return json(response, 500, { message: error.message || 'Unexpected server error.' }) }
  }
  const relative = url.pathname === '/' ? 'preview.html' : normalize(decodeURIComponent(url.pathname).replace(/^\/+/, ''))
  const file = join(root, relative)
  if (!file.startsWith(root) || !existsSync(file)) { response.writeHead(404); response.end('Not found'); return }
  response.writeHead(200, { ...securityHeaders, 'Content-Type': mime[extname(file)] ?? 'application/octet-stream', 'Cache-Control': 'no-store' })
  createReadStream(file).pipe(response)
})

server.listen(Number(process.env.PORT ?? 4173), '127.0.0.1', () => console.log(`After the Alert local server: http://127.0.0.1:${process.env.PORT ?? 4173}`))
process.on('SIGINT', () => { db.close(); server.close(() => process.exit(0)) })
