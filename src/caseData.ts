export type Evidence = {
  id: string
  time: string
  date: string
  source: 'FILE AUDIT' | 'IDENTITY' | 'HELP DESK' | 'NETWORK' | 'MESSAGING'
  title: string
  summary: string
  detail: string
  actor: string
  tag: string
}

export type CaseFile = {
  id: string
  title: string
  subtitle: string
  priority: 'LOW' | 'MEDIUM' | 'HIGH'
  duration: string
  complexity: number
  method: string
  theme: string
  brief: string
  people: { leadName: string; leadRole: string; leadClaim: string; techName: string; techRole: string; techClaim: string; quote: string }
  claims: { id: string; statement: string; proofSets: string[][]; expected: 'supported' | 'contradicted'; explanation: string }[]
  records: Evidence[]
}

export const evidence: Evidence[] = [
  {
    id: 'EV-0142', time: '02:14:08', date: 'OCT 24', source: 'FILE AUDIT',
    title: 'Scholarship results exported', summary: 'A full results archive was exported from the awards share.',
    detail: 'Object: /awards/2026/final_results.csv · Action: EXPORT · Size: 2.8 MB · Job context: nightly-awards-sync · Status: completed',
    actor: 'svc-awards-legacy', tag: 'EXPORT',
  },
  {
    id: 'EV-0141', time: '02:14:09', date: 'OCT 24', source: 'NETWORK',
    title: 'Destination host changed', summary: 'The transfer went to a host not seen in the prior seven runs.',
    detail: 'Destination: 185.231.72.19:443 · Previous destination: archive.northbridge.edu · TLS certificate issued 11 days ago · Data transfer: 2.8 MB outbound',
    actor: 'nightly-awards-sync', tag: 'NEW HOST',
  },
  {
    id: 'EV-0139', time: '02:14:02', date: 'OCT 24', source: 'IDENTITY',
    title: 'Service credential accepted', summary: 'A retained service account authenticated from the batch worker.',
    detail: 'Principal: svc-awards-legacy · Credential type: service token · Source: batch-03 (10.4.8.22) · Interactive login: no',
    actor: 'svc-awards-legacy', tag: 'SERVICE ACCOUNT',
  },
  {
    id: 'EV-0128', time: '02:14:08', date: 'OCT 23', source: 'FILE AUDIT',
    title: 'Scholarship results exported', summary: 'Same archive, same job, same minute. Sent to the usual host.',
    detail: 'Object: /awards/2026/final_results.csv · Action: EXPORT · Destination: archive.northbridge.edu · Job context: nightly-awards-sync',
    actor: 'svc-awards-legacy', tag: 'NORMAL RUN',
  },
  {
    id: 'EV-0092', time: '02:14:00', date: 'OCT 21', source: 'FILE AUDIT',
    title: 'Scholarship results exported', summary: 'A recurring overnight export appears in the audit history.',
    detail: 'Object: /awards/2026/final_results.csv · Action: EXPORT · Destination: archive.northbridge.edu · Job context: nightly-awards-sync',
    actor: 'svc-awards-legacy', tag: 'NORMAL RUN',
  },
  {
    id: 'EV-0104', time: '16:42:31', date: 'OCT 22', source: 'HELP DESK',
    title: 'Overnight awards job confirmed', summary: 'Technician documents the scheduled export and a pending destination renewal.',
    detail: 'Ticket HD-8821 · “Awards sync is expected to run at 02:14. Vendor endpoint renewal is still waiting on Procurement. Do not rotate the service token until the replacement is verified.”',
    actor: 'Mara Voss · IT Operations', tag: 'TICKET HD-8821',
  },
  {
    id: 'EV-0081', time: '09:06:13', date: 'OCT 10', source: 'IDENTITY',
    title: 'Employee account disabled', summary: 'Former analyst Rowan Hale left the university two weeks ago.',
    detail: 'Principal: rowan.hale · Account disabled by: IAM offboarding workflow · Service tokens owned by this user were flagged for review, not revoked.',
    actor: 'rowan.hale', tag: 'OFFBOARDED',
  },
  {
    id: 'EV-0079', time: '08:51:40', date: 'OCT 10', source: 'MESSAGING',
    title: '“The job is still running”', summary: 'A short operations chat references the legacy awards integration.',
    detail: 'Mara Voss: “Rowan’s account is off, but the awards sync still uses the token they set up. I asked Dev to confirm the new endpoint before Friday.”',
    actor: 'Mara Voss · IT Operations', tag: 'OPS CHAT',
  },
]

export const sources = ['ALL RECORDS', 'FILE AUDIT', 'IDENTITY', 'HELP DESK', 'NETWORK', 'MESSAGING'] as const

export const cases: CaseFile[] = [
  {
    id: '01', title: 'The 02:14 Export', subtitle: 'Scholarship results left the network before the morning announcement.', priority: 'HIGH', duration: '15–20 MIN', complexity: 2, method: 'TIMESTAMP CORRELATION', theme: 'SCHOLARSHIP OFFICE', brief: 'A routine overnight export went to a new destination. Reconstruct the scheduled activity, then establish what changed and decide how to contain it.', people: { leadName: 'Mara Voss', leadRole: 'IT Operations lead', leadClaim: 'Suspects Rowan’s former account is the cause.', techName: 'Dev Imani', techRole: 'Security engineer', techClaim: 'Thinks the scheduled job is routine, but the transfer may not be.', quote: 'I can pause the job, but the scholarship office needs those files by 08:00.' }, claims: [
      { id: 'routine', statement: 'The scheduled job was routine.', proofSets: [['EV-0128'], ['EV-0104']], expected: 'supported', explanation: 'An earlier run or the scheduling ticket supports the expected cadence.' },
      { id: 'destination', statement: 'Tonight’s destination changed.', proofSets: [['EV-0141']], expected: 'supported', explanation: 'The network record identifies the unfamiliar host.' },
      { id: 'identity', statement: 'The former employee signed in interactively.', proofSets: [['EV-0139', 'EV-0081']], expected: 'contradicted', explanation: 'The service token ran, but the account record shows no interactive login; this claim is not supported.' },
    ], records: evidence,
  },
  {
    id: '02', title: 'The Silent Restart', subtitle: 'A patient scheduling service went dark during its busiest hour.', priority: 'MEDIUM', duration: '12–16 MIN', complexity: 1, method: 'TIMELINE RECONSTRUCTION', theme: 'CAMPUS HEALTH', brief: 'Several teams blame a network outage. Compare the restart time with a certificate change and a maintenance window. Find the first failing dependency before restoring service.', people: { leadName: 'Nico Vale', leadRole: 'Service desk coordinator', leadClaim: 'Suspects the outage fell inside planned maintenance.', techName: 'Rafi Solis', techRole: 'Platform engineer', techClaim: 'Sees a certificate rotation just before the first failed probe.', quote: 'The scheduler is healthy, but the gateway can’t complete its handshake.' }, claims: [
      { id: 'cert', statement: 'The certificate change immediately preceded the outage.', proofSets: [['S-201', 'S-202']], expected: 'supported', explanation: 'The failed probes begin seconds after the gateway certificate is renewed.' },
      { id: 'maintenance', statement: 'The outage occurred in the approved maintenance window.', proofSets: [['S-198', 'S-202']], expected: 'contradicted', explanation: 'The ticket places maintenance at 23:00, hours after the 10:42 failure.' },
      { id: 'deploy', statement: 'The application release failed its own health checks.', proofSets: [['S-193', 'S-202']], expected: 'contradicted', explanation: 'The release checks passed; the gateway handshake is the first recorded failure.' },
    ], records: [
      { id: 'S-202', time: '10:42:18', date: 'NOV 04', source: 'NETWORK', title: 'Scheduling API stopped responding', summary: 'Health probes failed from three campus zones at once.', detail: 'service: clinic-scheduler · probe result: TLS handshake timeout · first failed request: 10:42:18.442', actor: 'health-api-gw', tag: 'SERVICE DOWN' },
      { id: 'S-201', time: '10:41:56', date: 'NOV 04', source: 'IDENTITY', title: 'Certificate renewed on gateway', summary: 'A new certificate was applied 22 seconds before alerts began.', detail: 'gateway: health-api-gw · certificate serial: 4F-19-82 · issuer: Campus PKI · change request: CHG-2901', actor: 'deploy-bot', tag: 'CERT CHANGE' },
      { id: 'S-198', time: '10:41:30', date: 'NOV 04', source: 'HELP DESK', title: 'Maintenance window approved', summary: 'The approved window begins at 23:00, not 10:40.', detail: 'Ticket HD-9120 · Scheduled for 23:00–23:20 · No emergency change was approved.', actor: 'Nico Vale · Service Desk', tag: 'HD-9120' },
      { id: 'S-193', time: '10:12:05', date: 'NOV 04', source: 'MESSAGING', title: 'Deployment marked healthy', summary: 'The new scheduler build passed its application checks.', detail: 'Release 6.8.2 · API unit checks passed · Database latency within baseline.', actor: 'deploy-bot', tag: 'RELEASE 6.8.2' },
      { id: 'S-187', time: '09:58:40', date: 'NOV 04', source: 'IDENTITY', title: 'Certificate chain staged', summary: 'The gateway now trusts the replacement campus certificate authority.', detail: 'Change CHG-2901 · Root added: Campus-Root-2026 · Old intermediate remains active until rotation.', actor: 'pki-admin', tag: 'PREP WORK' },
    ],
  },
  {
    id: '03', title: 'Borrowed Privilege', subtitle: 'A student research app suddenly gained access to staff records.', priority: 'HIGH', duration: '18–22 MIN', complexity: 3, method: 'PERMISSION DIFFING', theme: 'RESEARCH LAB', brief: 'The app’s service identity was approved for read-only research data. Audit the permission change and deployment trail to determine which action widened its access.', people: { leadName: 'Dr. Mina Ilyas', leadRole: 'Research principal investigator', leadClaim: 'Says approval covered anonymized research samples only.', techName: 'Nadi Chen', techRole: 'IAM analyst', techClaim: 'Is tracing a production role change from the deployment runner.', quote: 'The request did not include the staff directory. We need the exact role diff.' }, claims: [
      { id: 'approved', statement: 'The approval covered only anonymized research samples.', proofSets: [['P-317']], expected: 'supported', explanation: 'The help desk request lists only the research sample scope.' },
      { id: 'widened', statement: 'The service role was expanded beyond the approved scope.', proofSets: [['P-317', 'P-331']], expected: 'supported', explanation: 'Compare the approved scope with the role diff.' },
      { id: 'used', statement: 'The widened credential read staff records.', proofSets: [['P-331', 'P-329']], expected: 'supported', explanation: 'The access record follows the scope change and names the staff directory.' },
    ], records: [
      { id: 'P-331', time: '15:06:44', date: 'NOV 12', source: 'IDENTITY', title: 'Service role expanded', summary: 'The lab-ingest role gained access to the staff directory.', detail: 'Added scope: directory.staff.read · previous scope: research.samples.read · actor: ci-deploy-17 · change: IAM-448', actor: 'ci-deploy-17', tag: 'SCOPE CHANGE' },
      { id: 'P-329', time: '15:07:12', date: 'NOV 12', source: 'FILE AUDIT', title: 'Staff directory queried', summary: 'The app requested 3,482 employee records.', detail: 'Resource: /directory/staff · Action: LIST · Result: 200 · Credential: lab-ingest-prod', actor: 'lab-ingest-prod', tag: 'BULK READ' },
      { id: 'P-317', time: '14:44:05', date: 'NOV 12', source: 'HELP DESK', title: 'Research access approved', summary: 'Approval was limited to anonymized sample records.', detail: 'Request IAM-448 · Approved scopes: research.samples.read · Staff directory: explicitly excluded.', actor: 'Dr. Mina Ilyas · Lab PI', tag: 'APPROVAL' },
      { id: 'P-304', time: '13:20:17', date: 'NOV 12', source: 'MESSAGING', title: 'Pipeline needs directory mapping', summary: 'A developer asks for an easy path to staff names.', detail: '“The sample file has IDs but no display names. I can add the directory lookup if the role allows it.” Reply: “Wait for approval; keep the scope as-is for now.”', actor: 'Research Dev Channel', tag: 'CHAT' },
      { id: 'P-299', time: '15:05:58', date: 'NOV 12', source: 'NETWORK', title: 'Deployment runner requested token', summary: 'The build job fetched the production service credential.', detail: 'Runner: ci-deploy-17 · Repository: lab-ingest · Credential use: lab-ingest-prod · Job: deploy #741', actor: 'CI platform', tag: 'TOKEN USE' },
    ],
  },
  {
    id: '04', title: 'The Vanishing Backup', subtitle: 'A routine cleanup removed the only recoverable copy of a project archive.', priority: 'MEDIUM', duration: '16–20 MIN', complexity: 3, method: 'POLICY + EVENT CORRELATION', theme: 'DIGITAL ARCHIVE', brief: 'Storage records show a deletion, but the archive team says retention was enabled. Compare the deletion event, policy state, and actor path to learn whether recovery is still possible.', people: { leadName: 'Lila Petrov', leadRole: 'Digital archivist', leadClaim: 'Believes the seven-year retention lock should prevent deletion.', techName: 'Emil Rusu', techRole: 'Storage engineer', techClaim: 'Finds a retention exception moments before the cleanup.', quote: 'We need the policy history and replica status before declaring it unrecoverable.' }, claims: [
      { id: 'policy', statement: 'A retention exception was added before the deletion.', proofSets: [['B-509', 'B-510']], expected: 'supported', explanation: 'The policy change precedes the deletion by 14 seconds.' },
      { id: 'approval', statement: 'The exception had an approved change ticket.', proofSets: [['B-505', 'B-509']], expected: 'contradicted', explanation: 'The safety ticket requires locked objects to be excluded; the exception record has no approval.' },
      { id: 'replica', statement: 'A recent secondary copy was available for recovery.', proofSets: [['B-477', 'B-510']], expected: 'contradicted', explanation: 'The replica sync was skipped, leaving no second copy.' },
    ], records: [
      { id: 'B-510', time: '03:30:01', date: 'NOV 18', source: 'FILE AUDIT', title: 'Cold archive deleted', summary: 'The last copy of the Atlas oral-history project was removed.', detail: 'Object: archive/atlas-oral-history · Action: DELETE · Version count before: 1 · Retention lock: absent at deletion time.', actor: 'svc-archive-cleaner', tag: 'DELETE' },
      { id: 'B-509', time: '03:29:47', date: 'NOV 18', source: 'IDENTITY', title: 'Retention policy changed', summary: 'A policy exception removed the archive lock 14 seconds earlier.', detail: 'Policy: archive-retention-7y · Exclusion added: atlas-oral-history · Change ticket: CHG-3174 · Approval field: blank.', actor: 'svc-archive-cleaner', tag: 'POLICY DIFF' },
      { id: 'B-505', time: '02:58:20', date: 'NOV 18', source: 'HELP DESK', title: 'Cleanup job marked safe', summary: 'A ticket says the cleanup should skip all locked archives.', detail: 'HD-9441 · “Verify dry-run exclusions before tonight. Retention exceptions are not part of this cleanup.” Status: resolved.', actor: 'Ops rotation', tag: 'HD-9441' },
      { id: 'B-498', time: '03:28:02', date: 'NOV 18', source: 'MESSAGING', title: 'Manual exclusion requested', summary: 'A short note asks for the Atlas archive to be removed from retention.', detail: '“Storage is tight; exclude Atlas from the lock for tonight’s cleanup. I will file the formal request tomorrow.” Sender identity is a shared workstation session.', actor: 'Archive workstation 4', tag: 'UNVERIFIED' },
      { id: 'B-477', time: '18:05:18', date: 'NOV 17', source: 'NETWORK', title: 'Replica sync skipped', summary: 'The secondary region did not receive the latest archive version.', detail: 'Object: atlas-oral-history · Replica target: region-b · Status: skipped · Reason: policy hold on source object.', actor: 'replica-worker', tag: 'NO SECOND COPY' },
    ],
  },
]

export const dailyMissions = [
  { id: 'M1', title: 'Spot the outlier', prompt: 'Four logins came from the usual campus range. One came from a new country. Which session should you inspect?', choices: ['New country', 'Usual device', 'Campus subnet'], answer: 'new country', reward: 20, skill: 'LOGIN TRIAGE' },
  { id: 'M2', title: 'Follow the timestamp', prompt: 'A file was read at 09:12 and uploaded at 09:13. Which event should you compare next?', choices: ['The upload', 'A login from yesterday', 'The weather alert'], answer: 'the upload', reward: 15, skill: 'EVENT ORDER' },
  { id: 'M3', title: 'Check the scope', prompt: 'A tool only needs to read one folder. Which permission is safer: folder read or full drive access?', choices: ['Folder read', 'Full drive access', 'Owner permissions'], answer: 'folder read', reward: 25, skill: 'LEAST PRIVILEGE' },
]
