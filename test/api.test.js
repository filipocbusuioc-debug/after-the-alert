import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { mkdtemp, copyFile, mkdir, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createServer } from 'node:net'
import { fileURLToPath } from 'node:url'
import { after, before, test } from 'node:test'

const projectRoot = fileURLToPath(new URL('../', import.meta.url))
let sandbox, port, serverProcess, origin

async function freePort() {
  const listener = createServer()
  await new Promise((resolve, reject) => listener.once('error', reject).listen(0, '127.0.0.1', resolve))
  const { port: selected } = listener.address()
  await new Promise((resolve, reject) => listener.close((error) => error ? reject(error) : resolve()))
  return selected
}

before(async () => {
  sandbox = await mkdtemp(join(tmpdir(), 'after-the-alert-test-'))
  await copyFile(join(projectRoot, 'server.mjs'), join(sandbox, 'server.mjs'))
  await copyFile(join(projectRoot, 'preview.html'), join(sandbox, 'preview.html'))
  await mkdir(join(sandbox, 'src'))
  await copyFile(join(projectRoot, 'src', 'styles.css'), join(sandbox, 'src', 'styles.css'))
  await copyFile(join(projectRoot, 'src', 'extended.css'), join(sandbox, 'src', 'extended.css'))
  await copyFile(join(projectRoot, 'src', 'preview.js'), join(sandbox, 'src', 'preview.js'))
  port = await freePort()
  origin = `http://127.0.0.1:${port}`
  serverProcess = spawn(process.execPath, ['server.mjs'], {
    cwd: sandbox,
    env: { ...process.env, PORT: String(port), NODE_ENV: 'test', DEV_EMAIL_MODE: '1' },
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  let output = ''
  await new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error(`Test server did not start. ${output}`)), 10_000)
    serverProcess.stdout.on('data', (chunk) => {
      output += chunk.toString()
      if (output.includes(origin)) { clearTimeout(timeout); resolve() }
    })
    serverProcess.stderr.on('data', (chunk) => { output += chunk.toString() })
    serverProcess.once('error', (error) => { clearTimeout(timeout); reject(error) })
    serverProcess.once('exit', (code) => { clearTimeout(timeout); reject(new Error(`Test server exited (${code}). ${output}`)) })
  })
})

after(async () => {
  if (serverProcess && serverProcess.exitCode === null) {
    serverProcess.kill()
    await new Promise((resolve) => serverProcess.once('exit', resolve))
  }
  if (sandbox) await rm(sandbox, { recursive: true, force: true })
})

test('account, tutorial, exact daily solution, reward, and session protections', async () => {
  const home = await fetch(origin)
  assert.equal(home.status, 200)
  assert.match(home.headers.get('content-security-policy'), /frame-ancestors 'none'/)
  assert.equal(home.headers.get('x-content-type-options'), 'nosniff')

  const post = (path, data, cookie) => fetch(`${origin}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}) },
    body: JSON.stringify(data),
  })
  const email = `analyst-${Date.now()}@example.test`
  const registered = await post('/api/register', { displayName: 'Test Analyst', email, password: 'a secure test password' })
  assert.equal(registered.status, 200)

  const inbox = await fetch(`${origin}/api/dev-inbox?email=${encodeURIComponent(email)}`)
  const codeMessage = await inbox.json()
  const code = codeMessage.body.match(/\d{6}/)?.[0]
  assert.ok(code, 'local email contains a six-digit verification code')
  assert.equal((await post('/api/verify', { email, code })).status, 200)

  const login = await post('/api/login', { email, password: 'a secure test password' })
  assert.equal(login.status, 200)
  const cookie = login.headers.get('set-cookie')?.split(';')[0]
  assert.match(cookie ?? '', /^ata_session=/)
  assert.match(login.headers.get('set-cookie'), /HttpOnly/)
  assert.match(login.headers.get('set-cookie'), /SameSite=Strict/)

  const profileResponse = await fetch(`${origin}/api/profile`, { headers: { Cookie: cookie } })
  const { profile } = await profileResponse.json()
  assert.equal(profile.tutorialCompleted, false)
  assert.equal('solution' in profile.dailyQuest, false, 'the intended order stays server-side')
  assert.equal((await post('/api/daily/claim', { questId: profile.dailyQuest.id, solution: [] }, cookie)).status, 403)
  assert.equal((await post('/api/tutorial/complete', {}, cookie)).status, 200)

  const expectedOrders = {
    'approval-chain': ['request-opened', 'approval-recorded', 'role-live'],
    'phish-session': ['message-delivered', 'link-clicked', 'session-blocked'],
    'backup-policy': ['exception-added', 'cleanup-ran', 'replica-removed'],
    'service-recovery': ['certificate-rotated', 'probe-failed', 'service-restored'],
  }
  const intended = expectedOrders[profile.dailyQuest.id]
  assert.ok(intended, 'daily challenge has a known intended order')
  const incorrect = [intended[1], intended[0], intended[2]]
  const wrongAttempt = await post('/api/daily/claim', { questId: profile.dailyQuest.id, solution: incorrect }, cookie)
  assert.equal(wrongAttempt.status, 400)
  const afterWrongAttempt = await (await fetch(`${origin}/api/profile`, { headers: { Cookie: cookie } })).json()
  assert.equal(afterWrongAttempt.profile.credits, 40, 'incorrect order earns no currency')

  const correctAttempt = await post('/api/daily/claim', { questId: profile.dailyQuest.id, solution: intended }, cookie)
  const reward = await correctAttempt.json()
  assert.equal(correctAttempt.status, 200)
  assert.equal(reward.reward, 100)
  assert.equal(reward.profile.credits, 140)
  assert.equal((await post('/api/daily/claim', { questId: profile.dailyQuest.id, solution: intended }, cookie)).status, 409)
})
