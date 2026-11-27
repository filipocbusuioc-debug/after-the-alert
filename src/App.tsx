import { useEffect, useMemo, useRef, useState, type FormEvent, type MouseEvent } from 'react'
import {
  Activity, Archive, ArrowDownUp, ArrowRight, BookOpen, Check, ChevronDown, CircleHelp,
  Clock3, Database, FileSearch, Fingerprint, FolderKanban, GitCompareArrows,
  Link2, LockKeyhole, Menu, MessageSquareText, MoreHorizontal, Network, Pin, Search,
  ShieldAlert, ShieldCheck, Sparkles, TerminalSquare, X, Users, CircleDollarSign,
  GraduationCap, Trophy, UserRound, KeyRound, Mail, ChevronRight, Target, ClipboardCopy,
} from 'lucide-react'
import { cases, type CaseFile, type Evidence } from './caseData'

type View = 'investigation' | 'briefing' | 'report' | 'tutorial' | 'levels' | 'multiplayer' | 'missions'
type DailyQuest = { id: string; title: string; prompt: string; tiles: { id: string; title: string; detail: string }[]; claimedToday: boolean; currentStreak: number; streakDay: number; reward: number; claimedReward: number | null; streakRewards: number[] }
type AnalystProfile = { displayName: string; email: string; credits: number; hints?: string[]; tutorialCompleted?: boolean; createdAt?: string; statistics?: { puzzlesCompleted: number; byDifficulty: Record<'intro'|'standard'|'advanced', { completed: number; averageSeconds: number | null }> }; dailyQuest?: DailyQuest }
const caseHints: Record<string,string> = {
  '01': 'Compare the routine run from Oct 23 with tonight’s network record. The schedule is the same; the destination is not.',
  '02': 'The service stopped 22 seconds after the certificate update. The approved maintenance window was several hours later.',
  '03': 'Compare the approved scope in the request with the role change made by the deployment runner.',
  '04': 'The deletion became possible only after a retention exclusion was added. Check which event changed the policy first.',
}

function Portrait({ person, tone = 'teal' }: { person: 'mara' | 'dev'; tone?: 'teal' | 'amber' }) {
  return (
    <div className={`portrait portrait-${person} portrait-${tone}`} aria-label={`${person === 'mara' ? 'Mara Voss' : 'Dev Imani'} portrait`}>
      <div className="portrait-grid" />
      <svg viewBox="0 0 100 108" role="img" aria-hidden="true">
        <defs>
          <linearGradient id={`face-${person}`} x1="0" y1="0" x2="1" y2="1"><stop stopColor={person === 'mara' ? '#d3b09a' : '#b88365'} /><stop offset="1" stopColor={person === 'mara' ? '#8b665c' : '#67473f'} /></linearGradient>
          <linearGradient id={`jacket-${person}`} x1="0" y1="0" x2="0.8" y2="1"><stop stopColor={person === 'mara' ? '#172b2b' : '#18282a'} /><stop offset="1" stopColor="#0c1415" /></linearGradient>
        </defs>
        <path d="M12 108c2-22 13-34 38-36 27 2 38 14 40 36" fill={`url(#jacket-${person})`} />
        <path d="m35 74 15 15 16-15-5-11H40z" fill="#9a6b59" />
        <path d="M28 34c0-19 9-28 23-28s23 10 23 29v16c-2 18-13 28-24 28S29 66 27 49z" fill={`url(#face-${person})`} />
        <path d={person === 'mara' ? 'M27 41C20 11 37 2 53 4c18 2 25 14 22 34l-7-14c-11 5-22 4-34 1l-4 17-4-1z' : 'M25 40C21 12 34 3 51 4c20 0 28 14 24 37l-7-10-4-17c-7 12-21 16-37 15l-2 12z'} fill={person === 'mara' ? '#20201f' : '#141a19'} />
        <path d="M37 47h8m12 0h8" stroke="#261e1c" strokeWidth="2" strokeLinecap="round" />
        <path d="M45 62q6 4 12 0" fill="none" stroke="#5b3733" strokeWidth="1.6" strokeLinecap="round" />
        <path d="M31 43h15m8 0h15m-23 1h8" stroke={person === 'mara' ? '#b9c2b7' : '#859b91'} strokeWidth="1" opacity=".85" />
        <path d="M22 41c-4 0-6 4-4 8m62-8c4 1 5 5 3 9" fill="none" stroke={person === 'mara' ? '#60e0c1' : '#efb26e'} strokeWidth="2" />
        <path d="M19 50v-7m62 8v-7" stroke={person === 'mara' ? '#60e0c1' : '#efb26e'} strokeWidth="3" />
        <path d="m39 85 11 11 11-11" fill="none" stroke={person === 'mara' ? '#60e0c1' : '#efb26e'} strokeWidth="1.4" opacity=".75" />
      </svg>
      <div className="portrait-scan" />
      <span className="portrait-live"><i /> LIVE FEED</span>
    </div>
  )
}

function App() {
  const [view, setView] = useState<View>('investigation')
  const [caseId, setCaseId] = useState('01')
  const [source, setSource] = useState<string>('ALL RECORDS')
  const [query, setQuery] = useState('')
  const [pinned, setPinned] = useState<string[]>([])
  const [selected, setSelected] = useState<Evidence | null>(null)
  const [compareMode, setCompareMode] = useState(false)
  const [mobilePanel, setMobilePanel] = useState<'records' | 'board'>('records')
  const [showAll, setShowAll] = useState(false)
  const [toast, setToast] = useState('')
  const [accountOpen, setAccountOpen] = useState(false)
  const [accountMode, setAccountMode] = useState<'create' | 'verify' | 'login'>('create')
  const [accountMessage, setAccountMessage] = useState('')
  const [accountEmail, setAccountEmail] = useState('')
  const [profile, setProfile] = useState<AnalystProfile | null>(null)
  const [authReady, setAuthReady] = useState(false)
  const solveStartedAt = useRef<Record<string, number>>({})
  const [tutorialComplete, setTutorialComplete] = useState(true)
  const [coins, setCoins] = useState(() => Number(localStorage.getItem('ata-coins') ?? 40))
  const [tutorialStep, setTutorialStep] = useState(0)
  const [unlockedHints, setUnlockedHints] = useState<Record<string,string>>({})

  useEffect(() => {
    fetch('/api/profile').then((response) => response.ok ? response.json() : null).then((result) => {
      if (!result?.profile) return
      setProfile(result.profile); setCoins(result.profile.credits); localStorage.setItem('ata-coins', String(result.profile.credits))
      if (result.profile.tutorialCompleted) solveStartedAt.current['01'] = Date.now()
      setTutorialComplete(Boolean(result.profile.tutorialCompleted))
      if (!result.profile.tutorialCompleted) { setTutorialStep(0); setView('tutorial') }
      if (Array.isArray(result.profile.hints)) setUnlockedHints(Object.fromEntries(result.profile.hints.map((id: string) => [id, caseHints[id]])))
    }).catch(() => {}).finally(() => setAuthReady(true))
  }, [])

  useEffect(() => {
    if (profile && !profile.tutorialCompleted) { setTutorialComplete(false); setTutorialStep(0); setView('tutorial') }
  }, [profile])

  const currentCase = cases.find((item) => item.id === caseId) ?? cases[0]
  const caseEvidence = currentCase.records
  const isFeatureView = ['tutorial', 'levels', 'multiplayer', 'missions'].includes(view)

  const records = useMemo(() => caseEvidence.filter((item) => {
    const matchesSource = source === 'ALL RECORDS' || item.source === source
    const q = query.trim().toLowerCase()
    const matchesQuery = !q || `${item.title} ${item.summary} ${item.detail} ${item.actor} ${item.id}`.toLowerCase().includes(q)
    return matchesSource && matchesQuery
  }), [caseEvidence, source, query])
  const pinnedItems = pinned.map((id) => caseEvidence.find((item) => item.id === id)).filter((item): item is Evidence => Boolean(item))
  const comparison = pinnedItems.length >= 2 ? pinnedItems.slice(-2) : []

  const notify = (message: string) => { setToast(message); window.setTimeout(() => setToast(''), 2200) }
  const gateSignedOutClick = (event: MouseEvent<HTMLDivElement>) => {
    const target = event.target
    if (!(target instanceof Element)) return
    const control = target.closest('button,a,input,select,textarea,[role="button"],.event-card')
    if (!control || control.closest('.account-hub-backdrop,.account-modal,.account-continue-guest') || control.matches('.sign-in-button,.operator')) return
    if (profile) return
    event.preventDefault(); event.stopPropagation()
    if (!authReady) return
    setAccountMode('create'); setAccountMessage(''); setAccountOpen(true)
  }
  const signOut = async () => {
    try { await fetch('/api/logout', { method: 'POST' }) } catch { /* Clear the local view even if the server is offline. */ }
    setProfile(null); setTutorialComplete(true); setAccountMode('create'); setAccountMessage(''); setAccountOpen(false); setView('levels'); setPinned([]); notify('Signed out. Sign in to continue investigating.')
  }
  const navigate = (next: View) => {
    if (profile && !tutorialComplete && next !== 'tutorial') { setTutorialStep(0); setView('tutorial'); notify('Finish the required tutorial to unlock the investigation.'); return }
    setView(next)
  }
  const completeTutorial = async () => {
    if (profile) {
      try {
        const response = await fetch('/api/tutorial/complete', { method: 'POST' })
        const result = await response.json()
        if (!response.ok) { notify(result.message ?? 'Tutorial progress could not be saved.'); return }
      } catch { notify('Could not save tutorial progress. Try again while connected.'); return }
    }
    setTutorialComplete(true)
    setProfile((current) => current ? { ...current, tutorialCompleted: true } : current)
    notify('Tutorial complete. Investigation unlocked.')
    solveStartedAt.current[cases[0].id] = Date.now()
    setCaseId(cases[0].id); setPinned([]); setSource('ALL RECORDS'); setQuery(''); setView('investigation')
  }
  const togglePin = (item: Evidence) => {
    setPinned((current) => current.includes(item.id) ? current.filter((id) => id !== item.id) : [...current, item.id])
  }
  const openCase = (next: CaseFile) => {
    if (profile && !tutorialComplete) { setTutorialStep(0); setView('tutorial'); return }
    solveStartedAt.current[next.id] = Date.now(); setCaseId(next.id); setPinned([]); setSource('ALL RECORDS'); setQuery(''); setView('investigation')
  }
  const savePuzzleCompletion = async (completedCaseId: string) => {
    if (!profile) return false
    const startedAt = solveStartedAt.current[completedCaseId] ?? Date.now()
    const durationSeconds = Math.max(1, Math.round((Date.now() - startedAt) / 1000))
    try {
      const response = await fetch('/api/progress/complete', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ caseId: completedCaseId, durationSeconds }) })
      const result = await response.json()
      if (!response.ok) { notify(result.message ?? 'Puzzle statistics could not be saved.'); return false }
      if (result.profile) setProfile(result.profile)
      solveStartedAt.current[completedCaseId] = Date.now()
      notify('Puzzle complete. Your profile statistics were updated.')
      return true
    } catch { notify('Could not save puzzle statistics. Try again while connected.'); return false }
  }
  const claimDailyQuest = async (questId: string, solution: string[]) => {
    try {
      const response = await fetch('/api/daily/claim', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ questId, solution }) })
      const result = await response.json()
      if (!response.ok) { notify(result.message ?? 'Daily quest could not be claimed.'); return }
      setProfile(result.profile); setCoins(result.profile.credits); localStorage.setItem('ata-coins', String(result.profile.credits)); notify(result.message)
    } catch { notify('Could not save today’s daily quest. Try again while connected.') }
  }
  const useHint = async (caseToHint: CaseFile, cost: number) => {
    if (unlockedHints[caseToHint.id]) { notify('You already unlocked this case hint.'); return }
    if (coins < cost) { notify('Complete today’s quick quest and keep your streak to earn Cybercoins.'); return }
    if (profile) {
      try {
        const response = await fetch('/api/hints/redeem', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ caseId: caseToHint.id, cost }) })
        const result = await response.json()
        if (!response.ok) { notify(result.message ?? 'Could not redeem that hint.'); return }
        setCoins(result.credits); localStorage.setItem('ata-coins', String(result.credits)); setProfile((current) => current ? { ...current, credits: result.credits, hints: [...(current.hints ?? []), caseToHint.id] } : current)
      } catch { notify('Could not save this hint purchase to your account.'); return }
    }
    if (!profile) { const total = coins - cost; setCoins(total); localStorage.setItem('ata-coins', String(total)) }
    setUnlockedHints((current) => ({ ...current, [caseToHint.id]: caseHints[caseToHint.id] })); notify('Hint unlocked and added to the case notes.')
  }
  const submitAccount = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); setAccountMessage('Connecting to the local account service…')
    const form = new FormData(event.currentTarget)
    try {
      const endpoint = accountMode === 'login' ? '/api/login' : accountMode === 'verify' ? '/api/verify' : '/api/register'
      const response = await fetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(Object.fromEntries(form.entries())) })
      const result = await response.json()
      setAccountMessage(result.message ?? (response.ok ? 'Done.' : 'Request failed.'))
      if (response.ok && accountMode === 'create') { setAccountEmail(String(form.get('email') ?? '')); setAccountMode('verify') }
      if (response.ok && accountMode === 'verify') setAccountMode('login')
      if (response.ok && accountMode === 'login' && result.profile) { setProfile(result.profile); setCoins(result.profile.credits); localStorage.setItem('ata-coins', String(result.profile.credits)); if (result.profile.hints) setUnlockedHints(Object.fromEntries(result.profile.hints.map((id: string) => [id, caseHints[id]]))); if (result.profile.tutorialCompleted) solveStartedAt.current[caseId] = Date.now(); setAccountOpen(false); notify(`Signed in as ${result.profile.displayName}`) }
    } catch { setAccountMessage('The local account service is not running yet. Start the app server to create an account.') }
  }

  return (
    <div className={`app-shell case-theme-${caseId}`} onClickCapture={gateSignedOutClick}>
      <header className="topbar">
        <a className="brand" href="#home" onClick={(event) => { event.preventDefault(); setView('investigation') }}>
          <span className="brand-mark"><span /><span /><span /><span /></span>
          <span className="brand-name">AFTER<span>THE</span>ALERT</span>
          <span className="brand-divider" />
          <span className="brand-unit">NORTHBRIDGE / IR</span>
        </a>
        <nav className="main-nav" aria-label="Main navigation">
          <button className={view === 'investigation' || view === 'levels' ? 'nav-item active' : 'nav-item'} onClick={() => navigate('levels')}><Activity size={15} /> CASES</button>
          <button className={view === 'tutorial' ? 'nav-item active' : 'nav-item'} onClick={() => { setTutorialStep(0); navigate('tutorial') }}><GraduationCap size={15} /> HOW TO PLAY</button>
          <button className={view === 'missions' ? 'nav-item active' : 'nav-item'} onClick={() => navigate('missions')}><Trophy size={15} /> DAILY</button>
          <button className={view === 'multiplayer' ? 'nav-item active' : 'nav-item'} onClick={() => navigate('multiplayer')}><Users size={15} /> MULTIPLAYER</button>
        </nav>
        <div className="topbar-right">
          <button className="credit-chip" onClick={() => navigate('missions')}><CircleDollarSign size={14} /> {coins}</button>
        <span className="secure-chip"><LockKeyhole size={12} /> SECURE SESSION</span>
          {!profile && <button className="sign-in-button" onClick={() => { setAccountMode('login'); setAccountOpen(true); setAccountMessage('') }}>SIGN IN</button>}
          {profile && <button className="sign-in-button" onClick={signOut}>SIGN OUT</button>}
          <button className="operator" onClick={() => { if (!profile) setAccountMode('create'); setAccountOpen(true); setAccountMessage('') }}><span className="operator-avatar">{profile?.displayName.slice(0,1).toUpperCase() ?? 'A'}</span><span>ANALYST<br /><b>{profile?.displayName.toUpperCase() ?? 'CREATE ACCOUNT'}</b></span><ChevronDown size={13} /></button>
          <button className="icon-button help-button" aria-label="Help" onClick={() => notify('Case notes are available in the Case File tab.')}><CircleHelp size={17} /></button>
          <button className="icon-button mobile-menu" aria-label="Show records" onClick={() => setMobilePanel(mobilePanel === 'records' ? 'board' : 'records')}><Menu size={18} /></button>
        </div>
      </header>

      <main className="workspace">
        <section className="case-strip">
          <div className="case-title-block">
            <div className="eyebrow"><span className="status-pip" /> ACTIVE INCIDENT <span className="eyebrow-slash">/</span> CASE {currentCase.id}</div>
            <h1>{currentCase.title.split(' ')[0]} <em>{currentCase.title.split(' ').slice(1).join(' ')}</em></h1>
            <p>{currentCase.subtitle}</p>
          </div>
          <div className="incident-meta">
            <div className="meta-cell"><span>PRIORITY</span><b className="priority"><i /> {currentCase.priority}</b></div>
            <div className="meta-cell"><span>OPENED</span><b>OCT 24 <small>· 06:12</small></b></div>
            <div className="meta-cell deadline"><span>DECISION DUE</span><b><Clock3 size={14} /> 08:00 <small>· 01:48 REMAINING</small></b></div>
          </div>
          <div className="case-progress"><div className="progress-label"><span>INVESTIGATION PROGRESS</span><span>{pinned.length} CLUE{pinned.length === 1 ? '' : 'S'} PINNED</span></div><div className="progress-track"><span style={{ width: `${Math.min(15 + pinned.length * 14, 85)}%` }} /></div></div>
        </section>

        <div className={`content-grid ${isFeatureView ? 'content-feature' : ''}`}>
          <aside className={`left-rail ${mobilePanel === 'records' ? 'mobile-visible' : ''}`}>
            <div className="rail-heading"><div><span className="section-index">01</span><h2>Evidence sources</h2></div><button className="text-icon" onClick={() => { setSource('ALL RECORDS'); setQuery('') }} aria-label="Reset evidence filters"><ArrowDownUp size={15} /></button></div>
            <div className="source-list">
              <button className={`source-item ${source === 'ALL RECORDS' ? 'selected' : ''}`} onClick={() => setSource('ALL RECORDS')}><span className="source-icon"><Database size={15} /></span><span className="source-copy"><b>All records</b><small>{caseEvidence.length} collected items</small></span><span className="source-count">{String(caseEvidence.length).padStart(2, '0')}</span></button>
              <div className="source-group-label">SYSTEM LOGS</div>
              <button className={`source-item ${source === 'FILE AUDIT' ? 'selected' : ''}`} onClick={() => setSource('FILE AUDIT')}><span className="source-icon"><Archive size={15} /></span><span className="source-copy"><b>File activity</b><small>Exports & access</small></span><span className="unread-dot" /></button>
              <button className={`source-item ${source === 'IDENTITY' ? 'selected' : ''}`} onClick={() => setSource('IDENTITY')}><span className="source-icon"><Fingerprint size={15} /></span><span className="source-copy"><b>Account history</b><small>Sessions & changes</small></span></button>
              <button className={`source-item ${source === 'NETWORK' ? 'selected' : ''}`} onClick={() => setSource('NETWORK')}><span className="source-icon"><Network size={15} /></span><span className="source-copy"><b>Network traffic</b><small>Outbound connections</small></span><span className="source-alert">1</span></button>
              <div className="source-group-label">PEOPLE & CONTEXT</div>
              <button className={`source-item ${source === 'HELP DESK' ? 'selected' : ''}`} onClick={() => setSource('HELP DESK')}><span className="source-icon"><MessageSquareText size={15} /></span><span className="source-copy"><b>Help desk</b><small>Tickets & handoffs</small></span></button>
              <button className={`source-item ${source === 'MESSAGING' ? 'selected' : ''}`} onClick={() => setSource('MESSAGING')}><span className="source-icon"><TerminalSquare size={15} /></span><span className="source-copy"><b>Ops channel</b><small>Internal messages</small></span></button>
            </div>
            <div className="rail-divider" />
            <div className="people-heading"><span>PEOPLE OF INTEREST</span><button className="icon-button tiny" aria-label="More people" onClick={() => notify('Two people are attached to this case.') }><MoreHorizontal size={17} /></button></div>
            <button className="person-row" onClick={() => { setSource('ALL RECORDS'); setQuery(currentCase.people.leadName.split(' ')[0]) }}><span className="mini-portrait mini-rowan"><span>{currentCase.people.leadName.split(' ').map((part) => part[0]).join('')}</span><i /></span><span className="person-info"><b>{currentCase.people.leadName}</b><small>{currentCase.people.leadRole}</small></span><span className="person-flag">INTERVIEW</span></button>
              <button className="person-row" onClick={() => setSelected(caseEvidence.find((item) => item.source === 'HELP DESK') ?? caseEvidence.find((item) => item.source === 'NETWORK') ?? caseEvidence[0])}><Portrait person="mara" /><span className="person-info"><b>{currentCase.people.techName}</b><small>{currentCase.people.techRole}</small></span><span className="person-live"><i /> AVAILABLE</span></button>
            <div className="rail-tip"><Sparkles size={15} /><p><b>Analyst note</b><br />A familiar account can still perform an unfamiliar action.</p></div>
          </aside>

          <section className={`evidence-panel ${mobilePanel === 'records' ? 'mobile-visible' : ''}`}>
            {view === 'levels' ? <LevelSelect items={cases} activeId={caseId} coins={coins} hints={unlockedHints} onChoose={openCase} onHint={useHint} /> :
              view === 'tutorial' ? <Tutorial step={tutorialStep} setStep={setTutorialStep} onOpenCase={completeTutorial} mandatory={Boolean(profile && !tutorialComplete)} /> :
              view === 'missions' ? <Missions coins={coins} quest={profile?.dailyQuest} onClaim={claimDailyQuest} /> :
              view === 'multiplayer' ? <Multiplayer /> :
              view === 'briefing' ? <Briefing currentCase={currentCase} onStart={() => { solveStartedAt.current[caseId] ??= Date.now(); setView('investigation') }} /> :
              view === 'report' ? <Report currentCase={currentCase} pinnedItems={pinnedItems} onBack={() => setView('investigation')} onComplete={savePuzzleCompletion} /> : <>
              <div className="panel-header"><div><div className="eyebrow muted"><span className="section-index">02</span> INVESTIGATION DESK</div><h2>Activity stream</h2></div><div className="panel-actions"><span className="live-indicator"><i /> LIVE SYNC</span><button className="button-quiet" onClick={() => setView('briefing')}><BookOpen size={13} /> BRIEF</button><button className="button-quiet" onClick={() => setView('report')}><FolderKanban size={13} /> REPORT</button><button className="button-quiet timeline-control" onClick={() => setShowAll(!showAll)}><Clock3 size={14} /> {showAll ? 'LATEST FIRST' : 'TIMELINE'} <ChevronDown size={13} /></button></div></div>
               <div className="stream-toolbar"><div className="stream-tabs"><button className="stream-tab active" onClick={() => setSource('ALL RECORDS')}>ALL ACTIVITY <span>{String(caseEvidence.length).padStart(2, '0')}</span></button><button className="stream-tab" onClick={() => { setSource('FILE AUDIT'); setQuery('') }}>FLAGGED <span className="tab-alert">02</span></button></div><label className="search-box"><Search size={15} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search records..." /><kbd>⌘ K</kbd></label></div>
              <div className="active-filter">{source !== 'ALL RECORDS' ? <><span>FILTER</span> {source}<button onClick={() => setSource('ALL RECORDS')} aria-label="Clear filter"><X size={13} /></button></> : <><span>SOURCE</span> all systems <ChevronDown size={13} /></>}</div>
              <div className="stream-list">
                {records.length ? (showAll ? [...records].reverse() : records).map((item, index) => (
                  <article className={`event-card ${selected?.id === item.id ? 'focused' : ''} ${['NEW HOST','SERVICE DOWN','SCOPE CHANGE','DELETE'].includes(item.tag) ? 'event-alert' : ''}`} key={item.id} onClick={() => setSelected(item)}>
                    <div className="event-timeline"><span className={`timeline-dot ${['NEW HOST','SERVICE DOWN','SCOPE CHANGE','DELETE'].includes(item.tag) ? 'alert' : ''}`} /><span className="timeline-line" /></div>
                    <div className="event-time"><b>{item.time}</b><small>{item.date}</small></div>
                    <div className="event-content"><div className="event-meta"><span className={`source-label label-${item.source.toLowerCase().replace(' ', '-')}`}>{item.source}</span><span className="event-id">{item.id}</span>{['NEW HOST','SERVICE DOWN','SCOPE CHANGE','DELETE'].includes(item.tag) && <span className="anomaly-label"><ShieldAlert size={11} /> ANOMALY</span>}</div><h3>{item.title}</h3><p>{item.summary}</p><div className="event-footer"><span><TerminalSquare size={12} /> {item.actor}</span><span className="record-tag">{item.tag}</span></div></div>
                    <button className={`pin-button ${pinned.includes(item.id) ? 'is-pinned' : ''}`} aria-label={pinned.includes(item.id) ? 'Remove from evidence board' : 'Pin to evidence board'} onClick={(event) => { event.stopPropagation(); togglePin(item); if (!pinned.includes(item.id)) notify('Clue pinned to evidence board') }}><Pin size={15} /></button>
                    {index === 0 && item.id === 'EV-0142' && <div className="event-new">NEW</div>}
                  </article>
                )) : <div className="empty-state"><FileSearch size={25} /><b>No records match that search.</b><span>Try a different term or clear the source filter.</span></div>}
              </div>
              <button className="load-more" onClick={() => { setSource('ALL RECORDS'); setQuery('') }}><span>⌄</span> SHOW ALL CASE RECORDS <small>{String(caseEvidence.length).padStart(2, '0')} TOTAL</small></button>
            </>}
          </section>

          <aside className={`right-rail ${mobilePanel === 'board' ? 'mobile-visible' : ''}`}>
            <div className="rail-heading board-heading"><div><span className="section-index">03</span><h2>Evidence board</h2></div><span className="board-count">{String(pinned.length).padStart(2, '0')}</span></div>
            <p className="board-instruction">Pin records to keep them in view. Compare two to test a theory.</p>
            <div className={`board-canvas ${pinnedItems.length ? 'has-evidence' : ''}`}>
              <div className="board-watermark">NORTHBRIDGE<br /><span>INCIDENT RESPONSE</span></div>
              <div className="board-cross cross-a" /><div className="board-cross cross-b" />
              {comparison.length === 2 ? <div className="compare-stack"><div className="compare-link"><GitCompareArrows size={17} /><span>TIME / CONTEXT</span></div>{comparison.map((item) => <BoardCard key={item.id} item={item} onRemove={() => togglePin(item)} onSelect={() => setSelected(item)} />)}</div> : pinnedItems.length ? <div className="board-cards">{pinnedItems.slice(-3).map((item) => <BoardCard key={item.id} item={item} onRemove={() => togglePin(item)} onSelect={() => setSelected(item)} />)}</div> : <div className="board-empty"><div className="board-illustration"><span className="board-node node-a" /><span className="board-node node-b" /><span className="board-node node-c" /><span className="board-wire wire-a" /><span className="board-wire wire-b" /><Pin size={21} /></div><b>Your investigation, connected.</b><span>Pin a record to start building<br />your evidence trail.</span></div>}
              {pinnedItems.length > 0 && <div className="board-footer"><span><i /> {pinned.length} CLUE{pinned.length === 1 ? '' : 'S'} LINKED</span><button onClick={() => setPinned([])}>CLEAR BOARD</button></div>}
            </div>
            <button className={`compare-button ${pinnedItems.length >= 2 ? 'ready' : ''}`} disabled={pinnedItems.length < 2} onClick={() => { setCompareMode(!compareMode); notify(compareMode ? 'Comparison closed' : `Comparing ${comparison.map((x) => x.id).join(' ↔ ')}`) }}><GitCompareArrows size={15} /> {compareMode ? 'CLOSE COMPARISON' : 'COMPARE CLUES'} <span>{pinnedItems.length}/2</span></button>
            <div className="theory-card"><div className="theory-top"><span>WORKING THEORY</span><span className="theory-state"><i /> UNTESTED</span></div><p>{pinnedItems.length >= 2 ? `Compare the clues using ${currentCase.method.toLowerCase()}.` : 'Which event changed: the actor, the routine, the permission, or the destination?'}</p><button onClick={() => setSelected(caseEvidence.find((item) => item.source === 'NETWORK') ?? caseEvidence[0])}>TEST AGAINST EVIDENCE <ArrowRight size={13} /></button></div>
            <div className="ops-card"><div className="ops-card-top"><span>ON THE LINE</span><span>LIVE</span></div><div className="ops-person"><Portrait person="dev" tone="amber" /><div><b>{currentCase.people.techName}</b><small>{currentCase.people.techRole.toUpperCase()} <i>·</i> SECURE CHANNEL</small></div><button aria-label="Open secure channel" onClick={() => notify('Secure channel is available in the case file.')}><MessageSquareText size={15} /></button></div><p>“{currentCase.people.quote}”</p><button className="transcript-link" onClick={() => setView('briefing')}>OPEN CASE BRIEF <ArrowRight size={12} /></button></div>
          </aside>
        </div>
        <footer className="statusbar"><span><ShieldCheck size={13} /> NORTHBRIDGE SECURITY OPERATIONS</span><span>CASE DATA: SIMULATED <i /> BUILD 0.1.04</span><span><span className="status-led" /> ALL SYSTEMS NOMINAL</span></footer>
      </main>

      {selected && <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setSelected(null) }}><section className="detail-modal" role="dialog" aria-modal="true" aria-labelledby="detail-title"><div className="modal-top"><span className="eyebrow"><span className="status-pip" /> EVIDENCE DETAIL <span className="eyebrow-slash">/</span> {selected.id}</span><button className="icon-button" onClick={() => setSelected(null)} aria-label="Close"><X size={18} /></button></div><div className="modal-heading"><span className="source-label">{selected.source}</span><time>{selected.date} · {selected.time}</time></div><h2 id="detail-title">{selected.title}</h2><p className="modal-summary">{selected.summary}</p><div className="detail-data"><span>RECORD ID</span><b>{selected.id}</b><span>ACTOR / SOURCE</span><b>{selected.actor}</b><span>RAW RECORD</span><p>{selected.detail}</p></div><div className="modal-actions"><button className="button-quiet" onClick={() => { togglePin(selected); notify('Evidence board updated') }}><Pin size={14} /> {pinned.includes(selected.id) ? 'REMOVE FROM BOARD' : 'PIN TO BOARD'}</button><button className="button-primary" onClick={() => setSelected(null)}>DONE <Check size={14} /></button></div></section></div>}
      {toast && <div className="toast"><Check size={14} /> {toast}</div>}
      {accountOpen && <AccountHub profile={profile} mode={accountMode} setMode={setAccountMode} setMessage={setAccountMessage} email={accountEmail} setEmail={setAccountEmail} message={accountMessage} onSubmit={submitAccount} onClose={() => setAccountOpen(false)} />}
      {accountOpen && <button className="account-continue-guest" onClick={() => setAccountOpen(false)}>← CONTINUE AS GUEST</button>}
    </div>
  )
}

function LevelSelect({ items, activeId, coins, hints, onChoose, onHint }: { items: CaseFile[]; activeId: string; coins: number; hints: Record<string,string>; onChoose: (item: CaseFile) => void; onHint: (item: CaseFile, cost: number) => void }) {
  return <div className="feature-view levels-view"><div className="eyebrow muted"><span className="section-index">01</span> CASE ARCHIVE / FOUR INVESTIGATIONS</div><div className="feature-heading"><div><h2>Choose a case.</h2><p>Every incident uses the same investigation tools. Each one rewards a different way of reading the evidence.</p></div><div className="skill-summary"><Target size={18} /><span>INVESTIGATION SKILLS<br /><b>TIMELINES · ACCESS · POLICY</b></span></div></div><div className="level-grid">{items.map((item) => <article className={`level-card ${activeId === item.id ? 'current' : ''}`} key={item.id}><div className="level-card-top"><span className={`level-number level-tone-${item.id}`}>CASE {item.id}</span><span className={`difficulty difficulty-${item.complexity}`}>{['INTRO','STANDARD','ADVANCED'][item.complexity - 1]}</span></div><div className={`level-art level-art-${item.id}`}><span>{item.id === '01' ? '02:14' : item.id === '02' ? 'TLS // 0x1' : item.id === '03' ? 'ROLE ++' : 'ARCHIVE_04'}</span><i /></div><div className="level-card-body"><span className="case-kicker">{item.theme}</span><h3>{item.title}</h3><p>{item.brief}</p><div className="level-tags"><span><GitCompareArrows size={12} /> {item.method}</span><span><Clock3 size={12} /> {item.duration}</span></div>{hints[item.id]&&<div className="level-hint"><Sparkles size={13}/><span>{hints[item.id]}</span></div>}</div><div className="level-card-actions"><button className="button-primary" onClick={() => onChoose(item)}>{activeId === item.id ? 'RESUME CASE' : 'OPEN CASE'} <ArrowRight size={13} /></button><button className="hint-buy" onClick={() => onHint(item,1000)}><Sparkles size={13} /> HINT <b>1,000 CC</b></button></div></article>)}</div><div className="levels-note"><ShieldCheck size={15} /><span>Every case is fictional. Difficulty grows by adding more sources, conflicting explanations, or response tradeoffs.</span><span className="credits-mini"><CircleDollarSign size={13} /> {coins.toLocaleString()} CYBERCOINS</span></div></div>
}

const tutorialPages = [
  { kicker: 'STEP 01 / READ THE BRIEF', title: 'Start with a question, not a suspect.', body: 'Case 01: At 02:14, a scholarship results file left Northbridge University. It ran under a service account connected to Rowan Hale, who left two weeks ago. You have until 08:00 to advise IT.', example: 'Your first question: did something unusual happen to the account, to the export job, or to the destination?', tip: 'Keep more than one explanation alive until the records separate them.' },
  { kicker: 'STEP 02 / OPEN SOURCES', title: 'Collect records from different systems.', body: 'Open File activity for the export, Account history for the identity, Network traffic for where it went, and Help desk for the job schedule.', example: 'One record can show an action. A second source can give that action context.', tip: 'Start broad, then filter or search by a time, account, filename, host, or ticket number.' },
  { kicker: 'STEP 03 / PIN A CLUE', title: 'Save the records that matter.', body: 'Select a record to inspect its detail. Use the pin icon to add it to the evidence board. Pinning keeps a clue visible while you look elsewhere.', example: 'Pin EV-0142: “Scholarship results exported” at 02:14:08.', tip: 'A clue is useful when you can say which claim it supports.' },
  { kicker: 'STEP 04 / COMPARE', title: 'Line up two clues and look for what changed.', body: 'Compare tonight’s export with an earlier run. The time, file, and job match. The destination does not.', example: 'EV-0128 (Oct 23): archive.northbridge.edu → EV-0141 (Oct 24): 185.231.72.19', tip: 'The repeated 02:14 schedule makes the old account less conclusive. The new destination is the anomaly.' },
  { kicker: 'STEP 05 / REVISE YOUR THEORY', title: 'Update your explanation when the evidence changes.', body: 'The job appears routine, and the service token can run without Rowan signing in. The transfer destination changed. A forgotten credential may explain which account ran it, but not who changed the destination or why.', example: 'Stronger claim: “The scheduled job ran normally, but tonight it sent the archive to a new, unverified host.”', tip: 'Separate facts you proved from the person or cause you still cannot prove.' },
  { kicker: 'STEP 06 / CHOOSE A RESPONSE', title: 'Make a defensible call with time left.', body: 'You can disable the service account, pause the export job, or gather one more clue. Each has a cost: disruption, continued exposure, or delay.', example: 'Consider the scope of the risk, what evidence could disappear, and whether the job must run again before decisions are announced.', tip: 'You can identify the incident correctly and still choose a response that has avoidable consequences.' },
  { kicker: 'STEP 07 / REVIEW THE REPORT', title: 'Learn from the result.', body: 'Your report should distinguish supported claims, missed clues, and assumptions. The epilogue reflects your response as well as your conclusion.', example: 'A strong report says what the logs establish, what remains uncertain, and why your action is proportionate.', tip: 'There may be more than one reasonable response. Explain your tradeoff.' },
]

function Tutorial({ step, setStep, onOpenCase, mandatory }: { step: number; setStep: (step: number) => void; onOpenCase: () => void; mandatory: boolean }) {
  const page = tutorialPages[step]
  return <div className="feature-view tutorial-view"><div className="eyebrow muted"><span className="section-index">00</span> FIELD GUIDE / {mandatory ? 'REQUIRED TUTORIAL' : 'TUTORIAL'}</div><div className="feature-heading"><div><h2>How to investigate.</h2><p>A guided example using the first case. No cybersecurity experience needed.</p></div><span className="tutorial-time"><Clock3 size={14} /> ABOUT 5 MINUTES</span></div><div className="tutorial-layout"><div className="tutorial-steps">{tutorialPages.map((item,index)=><button key={item.kicker} disabled={mandatory && index>step} className={`tutorial-step ${index===step?'active':''} ${index<step?'done':''}`} onClick={()=>setStep(index)}><span>{index<step?<Check size={13}/>:`0${index+1}`}</span><b>{item.kicker.split('/')[1]}</b></button>)}</div><article className="tutorial-card"><div className="tutorial-card-top"><span>{page.kicker}</span><span>{String(step+1).padStart(2,'0')} / 07</span></div><h3>{page.title}</h3><p>{page.body}</p><div className="tutorial-example"><span>WORKED EXAMPLE</span><p>{page.example}</p></div><div className="tutorial-tip"><Sparkles size={15}/><p><b>Analyst habit</b><br/>{page.tip}</p></div><div className="tutorial-progress"><span style={{width:`${((step+1)/tutorialPages.length)*100}%`}}/></div><div className="tutorial-actions"><button className="button-quiet" disabled={step===0} onClick={()=>setStep(step-1)}>← PREVIOUS</button>{step<tutorialPages.length-1?<button className="button-primary" onClick={()=>setStep(step+1)}>NEXT LESSON <ArrowRight size={14}/></button>:<button className="button-primary" onClick={onOpenCase}>{mandatory ? 'COMPLETE TUTORIAL & CONTINUE' : 'START CASE 01'} <ArrowRight size={14}/></button>}</div></article></div><div className="tutorial-glossary"><b>QUICK GLOSSARY</b><span><strong>Event log</strong> A time-stamped record of an action.</span><span><strong>Service account</strong> An identity used by a program or scheduled job.</span><span><strong>Correlation</strong> Linking separate records by time, actor, or shared identifier.</span></div></div>
}

function Missions({ coins, quest, onClaim }: { coins: number; quest?: DailyQuest; onClaim: (questId: string, solution: string[]) => void }) {
  const [order, setOrder] = useState<string[]>([])
  useEffect(() => { setOrder(quest?.tiles.map((tile) => tile.id) ?? []) }, [quest?.id, quest?.tiles])
  if (!quest) return <div className="feature-view missions-view"><h2>Daily puzzle unavailable.</h2><p>Reload after signing in to load today’s challenge.</p></div>
  const moveTile = (index: number, direction: -1 | 1) => setOrder((current) => {
    const next = [...current]
    const target = index + direction
    if (target < 0 || target >= next.length) return current
    ;[next[index], next[target]] = [next[target], next[index]]
    return next
  })
  const tileById = new Map(quest.tiles.map((tile) => [tile.id, tile]))
  const completedDays = quest.currentStreak
  return <div className="feature-view missions-view"><div className="eyebrow muted"><span className="section-index">05</span> DAILY OPS / QUICK PUZZLE</div><div className="feature-heading"><div><h2>One short incident puzzle.</h2><p>Reconstruct a tiny event chain. Only the intended order earns Cybercoins for hints.</p></div><div className="credit-balance"><CircleDollarSign size={18}/><span>YOUR BALANCE<br/><b>{coins.toLocaleString()} CYBERCOINS</b></span></div></div><div className="mission-banner streak-banner"><div className="mission-emblem"><Trophy size={24}/></div><div><span>7-DAY CYBERCOIN STREAK · {completedDays}/7 CLAIMED</span><b>{quest.claimedToday ? `Day ${quest.currentStreak} reward collected` : `Today’s reward: ${quest.reward} Cybercoins`}</b><small>Miss a day and the streak starts again at day 1. Day 7 rewards 500 Cybercoins, then stays capped there.</small></div><div className="mission-total">{quest.claimedToday ? '✓' : `${quest.streakDay}`}<small>{quest.claimedToday ? 'CLAIMED' : 'OF 7'}</small></div></div><div className="streak-track">{quest.streakRewards.map((reward,index)=><div key={index} className={`streak-day ${index < completedDays ? 'claimed' : ''} ${!quest.claimedToday && index === quest.streakDay-1 ? 'current' : ''}`}><span>DAY {index+1}</span><b>{reward}</b><small>CC</small></div>)}</div><article className={`mission-card daily-quest-card ${quest.claimedToday ? 'mission-complete' : ''}`}><div className="mission-card-top"><span>TODAY’S DAILY PUZZLE · ABOUT 30 SECONDS</span><span className="mission-reward"><CircleDollarSign size={13}/> +{quest.claimedToday ? quest.claimedReward : quest.reward} CC</span></div><h3>{quest.title}</h3><p>{quest.prompt}</p><div className="daily-puzzle-list">{order.map((id,index)=>{const tile=tileById.get(id);if(!tile)return null;return <div className="daily-puzzle-tile" key={id}><span className="daily-puzzle-index">0{index+1}</span><div><b>{tile.title}</b><small>{tile.detail}</small></div><span className="daily-puzzle-controls"><button aria-label={`Move ${tile.title} earlier`} disabled={quest.claimedToday||index===0} onClick={()=>moveTile(index,-1)}>↑</button><button aria-label={`Move ${tile.title} later`} disabled={quest.claimedToday||index===order.length-1} onClick={()=>moveTile(index,1)}>↓</button></span></div>})}</div><button className="mission-submit" disabled={quest.claimedToday||order.length!==quest.tiles.length} onClick={()=>onClaim(quest.id,order)}>{quest.claimedToday?<><Check size={13}/> DAILY REWARD CLAIMED</>:<>SUBMIT ORDER & CLAIM {quest.reward} CYBERCOINS <ArrowRight size={13}/></>}</button><small className="daily-hint-note">Hints cost 1,000 Cybercoins each.</small></article></div>
}
function Multiplayer() {
  return <div className="feature-view multiplayer-view"><div className="eyebrow muted"><span className="section-index">06</span> MULTIPLAYER / CONCEPT</div><div className="feature-heading"><div><h2>Investigate together.</h2><p>A shared case room concept for comparing notes and splitting the work.</p></div><span className="coming-pill"><Users size={14}/> CO-OP CONCEPT</span></div><div className="coop-banner"><div className="coop-graphic"><span className="coop-orbit orbit-one"/><span className="coop-orbit orbit-two"/><span className="coop-core"><Users size={23}/></span><i className="coop-dot dot-one"/><i className="coop-dot dot-two"/><i className="coop-dot dot-three"/></div><div><span>SHARED INVESTIGATION WORKSPACE</span><h3>One case. More than one perspective.</h3><p>Players would be able to pin evidence, leave notes for teammates, and see which claims have support. Everyone keeps the same case timeline.</p><div className="coop-chips"><span><Pin size={12}/> SHARED BOARD</span><span><MessageSquareText size={12}/> TEAM NOTES</span><span><ShieldCheck size={12}/> SAME EVIDENCE</span></div></div></div><div className="multiplayer-panels"><article><span className="section-label">YOUR ROLE</span><div className="role-preview"><span className="role-avatar">A</span><div><b>Lead investigator</b><small>You coordinate the working theory and final report.</small></div><ChevronRight size={15}/></div><div className="role-preview"><span className="role-avatar role-avatar-alt">+</span><div><b>Evidence partner</b><small>They review a separate source and share useful finds.</small></div><ChevronRight size={15}/></div></article><article className="room-preview"><div className="section-label">TEAM ROOM PREVIEW</div><div className="room-code">CASE ROOM <b>•••• ••••</b></div><div className="room-slots"><span className="slot-filled">A</span><span>+</span><span>+</span><span>+</span></div><small>Room controls are a visual preview. Sessions and invites are not enabled.</small><button disabled>ROOM FEATURES COMING LATER</button></article></div><div className="multiplayer-foot"><LockKeyhole size={14}/> No matchmaking, invitations, or live sessions are enabled in this prototype.</div></div>
}

function AccountProfile({ profile, onClose }: { profile: AnalystProfile; onClose: () => void }) {
  const [copied, setCopied] = useState(false)
  const stats = profile.statistics ?? { puzzlesCompleted: 0, byDifficulty: { intro: { completed: 0, averageSeconds: null }, standard: { completed: 0, averageSeconds: null }, advanced: { completed: 0, averageSeconds: null } } }
  const createdAt = profile.createdAt ? new Date(profile.createdAt).toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' }) : 'Unavailable'
  const formatTime = (seconds: number | null) => seconds === null ? '—' : `${Math.floor(seconds / 60)}m ${String(seconds % 60).padStart(2, '0')}s`
  const copyStats = async () => {
    const text = [
      `After the Alert · ${profile.displayName}`,
      `Puzzles completed: ${stats.puzzlesCompleted}`,
      ...(['intro','standard','advanced'] as const).map((difficulty) => `${difficulty}: ${stats.byDifficulty[difficulty].completed} completed · average ${formatTime(stats.byDifficulty[difficulty].averageSeconds)}`),
    ].join('\n')
    try { await navigator.clipboard.writeText(text); setCopied(true); window.setTimeout(() => setCopied(false), 1800) }
    catch { setCopied(false) }
  }
  return <div className="modal-backdrop account-hub-backdrop"><section className="account-hub profile-hub" role="dialog" aria-modal="true" aria-labelledby="profile-title"><div className="modal-top"><span className="eyebrow"><span className="status-pip" /> ANALYST PROFILE / SAVED ACCOUNT</span><button className="icon-button" onClick={onClose} aria-label="Close profile"><X size={18} /></button></div><div className="profile-heading"><span className="profile-avatar">{profile.displayName.slice(0,1).toUpperCase()}</span><div><h2 id="profile-title">{profile.displayName}</h2><p>{profile.email}</p></div></div><div className="profile-overview"><article><small>ACCOUNT CREATED</small><b>{createdAt}</b></article><article><small>PUZZLES COMPLETED</small><b>{stats.puzzlesCompleted}</b></article></div><div className="profile-section-heading"><div><span className="section-label">SOLVE PERFORMANCE</span><h3>Average time by difficulty</h3></div><span className="profile-sync">ACCOUNT DATA</span></div><div className="profile-difficulty-list">{([['intro','INTRO'],['standard','STANDARD'],['advanced','ADVANCED']] as const).map(([difficulty,label]) => <div className="profile-difficulty-row" key={difficulty}><span className={`difficulty difficulty-${difficulty==='intro'?1:difficulty==='advanced'?3:2}`}>{label}</span><b>{formatTime(stats.byDifficulty[difficulty].averageSeconds)}</b><small>{stats.byDifficulty[difficulty].completed} completed</small></div>)}</div><p className="profile-footnote">Times are recorded when you submit a case report. Copy this summary to compare results with friends.</p><button className="button-primary profile-copy-button" onClick={copyStats}><ClipboardCopy size={14} /> {copied ? 'STATS COPIED' : 'COPY STATS TO COMPARE'}</button></section></div>
}

function AccountModal({ mode, setMode, email, setEmail, message, setMessage, onSubmit, onClose }: { mode: 'create'|'verify'|'login'; setMode: (mode:'create'|'verify'|'login')=>void; email: string; setEmail:(email:string)=>void; message:string; setMessage:(message:string)=>void; onSubmit:(event:FormEvent<HTMLFormElement>)=>void; onClose:()=>void }) {
  const [verificationCode, setVerificationCode] = useState('')
  const resendCode = async () => {
    try { const response = await fetch('/api/resend-code', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email }) }); const result = await response.json(); setMessage(result.message ?? 'Request complete.') }
    catch { setMessage('The local account service is not running yet.') }
  }
  const loadLocalCode = async () => {
    try {
      const response = await fetch(`/api/dev-inbox?email=${encodeURIComponent(email)}`)
      const result = await response.json()
      const code = result.body?.match(/\d{6}/)?.[0]
      if (!response.ok || !code) throw new Error(result.message ?? 'No local verification email was found.')
      setVerificationCode(code); setMessage('Local development email loaded. Use this code for this local test account.')
    } catch (error) { setMessage(error instanceof Error ? error.message : 'Could not load the local verification email.') }
  }
  return <div className="modal-backdrop" onMouseDown={(event)=>{if(event.target===event.currentTarget)onClose()}}><section className="account-modal" role="dialog" aria-modal="true" aria-labelledby="account-title"><div className="modal-top"><span className="eyebrow"><span className="status-pip"/> PLAYER IDENTITY / LOCAL DATABASE</span><button className="icon-button" onClick={onClose} aria-label="Close"><X size={18}/></button></div><div className="account-icon"><UserRound size={21}/></div><h2 id="account-title">{mode==='create'?'Create your analyst account':mode==='verify'?'Verify your email':'Welcome back'}</h2><p>{mode==='create'?'Save your case progress and Cybercoin balance on this device.':mode==='verify'?`Enter the 6-digit code sent to ${email}.`:'Sign in to your verified analyst account.'}</p><form onSubmit={onSubmit}>{mode!=='verify'&&<>{mode==='create'&&<label>DISPLAY NAME<input name="displayName" placeholder="e.g. Alex Morgan" minLength={2} required/></label>}<label>EMAIL ADDRESS<input name="email" type="email" value={email} onChange={(event)=>setEmail(event.target.value)} placeholder="analyst@example.com" required/></label><label>PASSWORD<input name="password" type="password" minLength={10} placeholder="At least 10 characters" required autoComplete={mode==='login'?'current-password':'new-password'}/></label></>}{mode==='verify'&&<><input type="hidden" name="email" value={email}/><label>VERIFICATION CODE<input name="code" inputMode="numeric" pattern="[0-9]{6}" maxLength={6} placeholder="000000" value={verificationCode} onChange={(event)=>setVerificationCode(event.target.value)} required/></label></>}<button className="button-primary account-submit" type="submit">{mode==='create'?'CREATE ACCOUNT':mode==='verify'?'VERIFY EMAIL':'SIGN IN'} <ArrowRight size={14}/></button></form>{mode==='verify'&&<><button type="button" className="resend-code" onClick={resendCode}>RESEND VERIFICATION CODE</button><button type="button" className="resend-code" onClick={loadLocalCode}>GET LOCAL TEST EMAIL</button></>}{message&&<div className="account-message"><Mail size={14}/><span>{message}</span></div>}<div className="account-switch">{mode==='create'?<>Already registered? <button onClick={()=>{setMode('login');setMessage('')}}>Sign in</button></>:mode==='login'?<>New here? <button onClick={()=>{setMode('create');setMessage('')}}>Create an account</button></>:<>Already verified? <button onClick={()=>{setMode('login');setMessage('')}}>Sign in</button></>}</div><div className="account-privacy"><KeyRound size={13}/> Passwords are salted hashes. Codes expire after 15 minutes.</div></section></div>
}

function AccountHub({ profile, mode, setMode, setMessage, email, setEmail, message, onSubmit, onClose }: { profile: AnalystProfile | null; mode: 'create' | 'verify' | 'login'; setMode: (mode: 'create' | 'verify' | 'login') => void; setMessage: (message: string) => void; email: string; setEmail: (email: string) => void; message: string; onSubmit: (event: FormEvent<HTMLFormElement>) => void; onClose: () => void }) {
  const [showForm, setShowForm] = useState(mode === 'login')
  if (profile) return <AccountProfile profile={profile} onClose={onClose} />
  if (showForm) return <AccountModal mode={mode} setMode={setMode} email={email} setEmail={setEmail} message={message} setMessage={setMessage} onSubmit={onSubmit} onClose={onClose} />
  return <div className="modal-backdrop account-hub-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}><section className="account-hub" role="dialog" aria-modal="true" aria-labelledby="account-hub-title"><div className="modal-top"><span className="eyebrow"><span className="status-pip" /> ANALYST ACCESS</span><button className="icon-button" onClick={onClose} aria-label="Close account options"><X size={18} /></button></div><div className="account-icon"><UserRound size={21} /></div><h2 id="account-hub-title">Welcome, analyst.</h2><p>Choose how you want to enter the investigation workspace.</p><button className="account-choice" onClick={() => { setMode('login'); setMessage(''); setShowForm(true) }}><span><b>Sign in</b><small>I already have an analyst account.</small></span><ArrowRight size={17} /></button><button className="account-choice create-choice" onClick={() => { setMode('create'); setMessage(''); setShowForm(true) }}><span><b>Create account</b><small>Register and verify an email address.</small></span><ArrowRight size={17} /></button><div className="account-hub-note"><LockKeyhole size={13} /> Your local account saves puzzle progress and Cybercoins.</div></section></div>
}

function BoardCard({ item, onRemove, onSelect }: { item: Evidence; onRemove: () => void; onSelect: () => void }) {
  return <div className="board-card" role="button" tabIndex={0} onClick={onSelect} onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') onSelect() }}><span className="board-card-line"><span>{item.source}</span><button aria-label="Remove clue" onClick={(event) => { event.stopPropagation(); onRemove() }}><X size={12} /></button></span><b>{item.title}</b><span className="board-card-foot"><time>{item.date} · {item.time}</time><Link2 size={12} /></span></div>
}

function Briefing({ currentCase, onStart }: { currentCase: CaseFile; onStart: () => void }) {
  return <div className="briefing-view"><div className="eyebrow muted"><span className="section-index">02</span> CASE FILE / BRIEFING</div><div className="briefing-hero"><div><span className="case-kicker">NORTHBRIDGE UNIVERSITY · INCIDENT {currentCase.id} · {currentCase.theme}</span><h2>{currentCase.title.split(' ').slice(0, 2).join(' ')}<br /><em>{currentCase.title.split(' ').slice(2).join(' ') || 'incident brief'}</em></h2><p>{currentCase.brief}</p></div><div className="briefing-stamp"><ShieldAlert size={30} /><span>CONFIDENTIAL<br />INTERNAL USE</span></div></div><div className="briefing-columns"><div className="briefing-brief"><span className="section-label">YOUR MANDATE</span><p>Use the incident records to decide what happened, which parts you can prove, and what action is proportionate before the decision deadline.</p><div className="briefing-dossier"><b><Clock3 size={14} /> {currentCase.duration} · {currentCase.priority} PRIORITY</b><span>{currentCase.method} is the core investigation skill in this case. Look for evidence that links two records.</span></div></div><div className="briefing-contacts"><span className="section-label">PEOPLE TO VERIFY</span><div className="briefing-person"><Portrait person="mara" /><div><b>{currentCase.people.leadName}</b><span>{currentCase.people.leadRole.toUpperCase()}</span><small>{currentCase.people.leadClaim}</small></div></div><div className="briefing-person"><Portrait person="dev" tone="amber" /><div><b>{currentCase.people.techName}</b><span>{currentCase.people.techRole.toUpperCase()}</span><small>{currentCase.people.techClaim}</small></div></div></div></div><div className="briefing-actions"><span><LockKeyhole size={13} /> SIMULATED INCIDENT · NO LIVE SYSTEMS</span><button className="button-primary" onClick={onStart}>OPEN INVESTIGATION <ArrowRight size={14} /></button></div></div>
}

function Report({ currentCase, pinnedItems, onBack, onComplete }: { currentCase: CaseFile; pinnedItems: Evidence[]; onBack: () => void; onComplete: (caseId: string) => Promise<boolean> }) {
  const [choice, setChoice] = useState('pause')
  const [submitted, setSubmitted] = useState(false)
  const [saving, setSaving] = useState(false)
  const matchedClaims = currentCase.claims.map((claim) => ({
    ...claim,
    evidenced: claim.proofSets.some((set) => set.every((id) => pinnedItems.some((item) => item.id === id))),
  }))
  const evidencedCount = matchedClaims.filter((claim) => claim.evidenced).length
  const choices = [
    { id: 'disable', title: 'Contain the implicated identity or control', text: 'Strong containment. Check for dependent services before cutting access.' },
    { id: 'pause', title: 'Pause the affected process', text: 'Limit repeat impact while preserving useful evidence for follow-up.' },
    { id: 'gather', title: 'Gather one more clue', text: 'Reduce uncertainty before acting, with some risk of further delay.' },
  ]
  const submitReport = async () => {
    if (saving) return
    setSaving(true)
    try { if (await onComplete(currentCase.id)) setSubmitted(true) }
    finally { setSaving(false) }
  }
  return <div className="report-view"><div className="eyebrow muted"><span className="section-index">04</span> INCIDENT RESPONSE / DECISION</div><div className="report-title"><span className="report-icon"><ShieldAlert size={22} /></span><div><h2>Make your call.</h2><p>Separate what the records prove from what remains uncertain.</p></div></div>{submitted ? <div className="report-result"><span className="result-check"><Check size={23} /></span><div className="eyebrow">DECISION RECORDED · CASE {currentCase.id}</div><h3>{evidencedCount} of {matchedClaims.length} claims supported by pinned evidence.</h3><p>{choice === 'pause' ? 'Pausing the affected process limits repeat impact while the team preserves records and checks connected services.' : choice === 'disable' ? 'Disabling the implicated control stops its access, with a follow-up needed to check for dependent services and preserve the relevant audit trail.' : 'Gathering one more clue can reduce uncertainty, but the team should watch for repeat activity while investigating.'}</p><div className="report-claim-results">{matchedClaims.map((claim) => <div key={claim.id}><span className={claim.evidenced ? (claim.expected === 'supported' ? 'claim-right' : 'claim-wrong') : ''}>{claim.evidenced ? claim.expected === 'supported' ? 'SUPPORTED' : 'CONTRADICTED' : 'NOT PROVED'}</span><b>{claim.statement}</b><small>{claim.evidenced ? claim.explanation : 'Pin a matching record to support or test this claim.'}</small></div>)}</div><button className="button-primary" onClick={onBack}>RETURN TO CASE <ArrowRight size={14} /></button></div> : <><div className="claim-box"><span className="section-label">CLAIMS TO CHECK · {currentCase.method}</span><p>Pin the records that support or contradict each statement. One earlier record or a scheduling ticket can prove a routine pattern.</p><div className="report-claim-list">{matchedClaims.map((claim) => <div key={claim.id}><span className={claim.evidenced ? (claim.expected === 'supported' ? 'claim-right' : 'claim-wrong') : ''}>{claim.evidenced ? claim.expected === 'supported' ? 'SUPPORTED' : 'CONTRADICTED' : 'NEEDS EVIDENCE'}</span><b>{claim.statement}</b></div>)}</div></div><div className="section-label response-label">CHOOSE YOUR RESPONSE <span>{currentCase.priority} PRIORITY</span></div><div className="response-options">{choices.map((option, index) => <button key={option.id} className={`response-option ${choice === option.id ? 'chosen' : ''}`} onClick={() => setChoice(option.id)}><span className="choice-radio">{choice === option.id && <i />}</span><span className="choice-number">0{index + 1}</span><span className="choice-copy"><b>{option.title}</b><small>{option.text}</small></span><ArrowRight size={15} /></button>)}</div><div className="report-actions"><button className="button-quiet" onClick={onBack}>BACK TO EVIDENCE</button><button className="button-primary" onClick={submitReport} disabled={saving}>{saving ? 'SAVING…' : 'SUBMIT INCIDENT REPORT'} <ArrowRight size={14} /></button></div></>}</div>
}

export default App
