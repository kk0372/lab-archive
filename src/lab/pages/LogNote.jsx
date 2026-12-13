/* ==========================================================
   RF-01 / 글 로그 읽기 화면 (/logs/note/:id) — 리디자인 STEP 7-C
   Research logs 기록에 붙은 긴 글. 읽기 화면은 Chronicles의 Reader를 그대로 씀
   잠긴 글은 그 글의 비밀번호로만 열림 (사이트 공통 열람 코드로는 안 열림)
   ========================================================== */
import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { TLink, useGo } from '../Layout.jsx'
import {
  fetchPost,
  unlockClassified,
  savedCode,
  dayNumber,
  pad2,
  pad4,
} from '../data/api.js'
import { useAuth } from '../data/auth.js'
import { loadSerif } from '../data/reading.js'
import {
  fetchAttachmentStubs,
  openAttachment,
  savedPass,
  forgetPass,
  attachCode,
  attachLabel,
} from '../data/attachments.js'
import { Reader } from './ChronicleRead.jsx'
import './admin.css'
import './chronicles.css'

const dayText = (n) =>
  n == null ? 'DAY ???' : n < 1 ? 'PRE-OBS.' : `DAY ${String(n).padStart(3, '0')}`

function fmtDate(iso) {
  if (!iso) return '—'
  const d = new Date(iso)
  return `${d.getFullYear()}.${pad2(d.getMonth() + 1)}.${pad2(d.getDate())}`
}

/* 붙어 있는 기록 (classified면 이 탭에서 연 열람 코드로) */
async function loadParent(logId) {
  const p = await fetchPost(logId).catch(() => null)
  if (p) return p
  const code = savedCode()
  if (!code) return null
  const r = await unlockClassified(code)
  return r.ok ? r.posts.find((x) => x.id === logId) ?? null : null
}

async function loadNote(id, owner) {
  const byLog = await fetchAttachmentStubs()
  let stub = null
  let siblings = []
  for (const list of byLog.values()) {
    const hit = list.find((a) => a.id === id)
    if (hit) {
      stub = hit
      siblings = list.filter((a) => a.kind === hit.kind)
      break
    }
  }
  if (!stub || stub.kind !== 'note') return { kind: 'missing' }

  const parent = await loadParent(stub.log_id)
  const n = siblings.findIndex((a) => a.id === id) + 1
  const base = { stub, parent, n }

  if (owner || !stub.locked || savedPass(id)) {
    const r = await openAttachment(id)
    if (r.ok) return { ...base, kind: 'open', item: r.item }
    if (r.reason === 'denied') forgetPass(id)
    else if (r.reason === 'missing') return { kind: 'missing' }
    else throw new Error('open failed')
  }
  return { ...base, kind: 'locked' }
}

/* ── 잠긴 글로그: 비밀번호 + 힌트 ── */
function PassGate({ stub, label, onOpened }) {
  const [pass, setPass] = useState('')
  const [status, setStatus] = useState('idle') // idle | busy | error
  const [attempts, setAttempts] = useState(0)
  const busy = status === 'busy'
  const code = attachCode(stub)

  const onSubmit = async (e) => {
    e.preventDefault()
    if (busy || !pass) return
    setStatus('busy')
    const r = await openAttachment(stub.id, pass)
    if (!r.ok) {
      setAttempts((n) => n + 1)
      setStatus('error')
      setPass('')
      return
    }
    onOpened(r.item)
  }

  return (
    <div className="rf-read__grid">
      <div className="rf-read__sealed">
        <div className="rf-read__seal">
          <span className="rf-read__sealtag">[Locked]</span>
          <b>{code}</b>
          <span>{label} · sealed</span>
        </div>
      </div>

      <form className="rf-read__gate" onSubmit={onSubmit} noValidate>
        <p className="rf-label">(Passphrase required)</p>
        {stub.title_hidden || !stub.title ? (
          <span className="rf-read__redact" aria-hidden="true" />
        ) : (
          <h1 className="rf-read__title rf-read__title--gate">{stub.title}</h1>
        )}
        <p className="rf-read__lead">
          This log has its own passphrase. The archive access code does not open it.
        </p>

        {stub.hint && (
          <p className="rf-label rf-mono rf-read__hint">
            Hint — <span>{stub.hint}</span>
          </p>
        )}

        <label className="rf-field">
          <span className="rf-label rf-field__label">(Passphrase)</span>
          <input
            className="rf-field__input"
            type="password"
            name="log-passphrase"
            autoComplete="off"
            spellCheck="false"
            autoFocus
            value={pass}
            onChange={(e) => {
              setPass(e.target.value)
              if (status === 'error') setStatus('idle')
            }}
            placeholder="••••••••"
          />
        </label>

        <button
          type="submit"
          className={`rf-btn${busy ? ' is-busy' : ''}`}
          disabled={busy || !pass}
        >
          <span>{busy ? 'Verifying…' : 'Open log'}</span>
          <span aria-hidden="true">→</span>
          <i className="rf-btn__progress" aria-hidden="true" />
        </button>

        <p
          className={`rf-label rf-admin__msg${status === 'error' ? ' is-alert' : ''}`}
          role="status"
          aria-live="polite"
        >
          {status === 'error'
            ? `Access denied — passphrase rejected · attempt ${pad2(attempts)}`
            : `Logged ${fmtDate(stub.created_at)} · all access attempts are logged.`}
        </p>
      </form>
    </div>
  )
}

export default function LogNote() {
  const { id } = useParams()
  const noteId = Number(id)
  const valid = Number.isInteger(noteId) && noteId > 0
  const go = useGo()
  const { loading, user, owner } = useAuth()
  const userId = user?.id ?? null

  const [state, setState] = useState({ kind: 'loading' })

  useEffect(() => {
    loadSerif()
  }, [])

  useEffect(() => {
    if (!valid || loading) return
    let alive = true
    setState({ kind: 'loading' })
    loadNote(noteId, owner === true)
      .then((r) => alive && setState(r))
      .catch((err) => {
        console.warn('[RF-01] log note unavailable:', err)
        if (alive) setState({ kind: 'failed' })
      })
    return () => {
      alive = false
    }
  }, [noteId, valid, loading, userId, owner])

  const backTo = state.stub ? `/logs?at=${state.stub.log_id}` : '/logs'

  /* Esc → 기록으로 */
  useEffect(() => {
    const onKey = (e) => {
      if (e.key !== 'Escape' || e.target?.closest?.('input, textarea, select')) return
      if (document.documentElement.classList.contains('rf-menu-open')) return
      go(backTo)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [go, backTo])

  const kind = valid ? state.kind : 'missing'
  const code = state.stub ? attachCode(state.stub) : '—'
  const label = state.stub ? attachLabel(state.stub, state.n) : 'Log'
  const parent = state.parent
  const when = parent ? parent.observed_at ?? parent.created_at : null
  const entry = parent
    ? `${dayText(dayNumber(when))} · #${pad4(parent.id)}`
    : state.stub
      ? `#${pad4(state.stub.log_id)}`
      : '—'

  const statusText = {
    loading: 'Retrieving…',
    open: 'Log on file',
    locked: 'Sealed',
    missing: 'Not found',
    failed: 'Retrieval failed',
  }[kind]

  return (
    <main className="rf-read">
      <div className="rf-read__top">
        <span className="rf-label">(06) Log reading</span>
        <span className="rf-label rf-mono">{code}</span>
      </div>

      <div className="rf-read__bar">
        <TLink to={backTo} className="rf-label rf-read__back">
          ← {parent ? dayText(dayNumber(when)) : 'Research logs'}
        </TLink>
        <span className={`rf-label rf-mono${kind === 'failed' ? ' rf-admin__alert' : ''}`}>
          {statusText}
        </span>
      </div>

      {kind === 'loading' && <p className="rf-label rf-admin__loading">Retrieving log…</p>}

      {kind === 'failed' && (
        <p className="rf-label rf-read__state rf-admin__alert">Retrieval failed — reload to retry.</p>
      )}

      {kind === 'missing' && (
        <>
          <h1 className="rf-display rf-read__missing">No record</h1>
          <p className="rf-label rf-read__state">
            {valid
              ? `Log #${pad4(noteId)} not found — or its entry is sealed. Open the entry in Research logs first.`
              : 'Unknown address.'}
          </p>
        </>
      )}

      {kind === 'locked' && (
        <PassGate
          stub={state.stub}
          label={label}
          onOpened={(item) => setState((s) => ({ ...s, kind: 'open', item, unlocked: true }))}
        />
      )}

      {kind === 'open' && (
        <Reader
          key={state.item.id}
          post={state.item}
          owner={owner}
          html
          code={code}
          progressKey={`n${state.item.id}`}
          access={state.item.locked ? 'passphrase' : 'public'}
          editTo={`/admin/logs/${state.item.log_id}?from=${encodeURIComponent(`/logs/note/${state.item.id}`)}`}
          spec={[
            ['Entry', entry],
            ['Attached', label],
          ]}
        />
      )}
    </main>
  )
}
