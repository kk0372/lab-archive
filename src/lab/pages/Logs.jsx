import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useSearchParams } from 'react-router-dom'
import { getLenis } from '../smooth.js'
import { TLink, useGo } from '../Layout.jsx'
import {
  fetchSection,
  unlockClassified,
  savedCode,
  classifiedCode,
  dayNumber,
  DAY_ONE,
  pad2,
  pad4,
} from '../data/api.js'
import { useAuth } from '../data/auth.js'
import {
  fetchAttachmentStubs,
  openAttachment,
  savedPass,
  forgetPass,
  orderDay,
  isHolder,
  ensureDayHolder,
} from '../data/attachments.js'
import { sanitizeHtml } from '../data/html.js'
import './logs.css'

const FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'yeon', label: '서예온', code: 'S-01' },
  { id: 'evie', label: '이비', code: 'S-02' },
]
/* 첨부 종류로 거르기 (STEP 7-C) */
const KIND_FILTERS = [
  { id: null, label: 'Any' },
  { id: 'note', label: 'Logs' },
  { id: 'memo', label: 'Memos' },
]
const WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const LONG = 700 // 이 글자 수를 넘으면 접어서 보여줌

/* 관찰 시각 (없으면 작성일) */
const when = (r) => new Date(r.observed_at ?? r.created_at)
const dateKey = (d) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`
const fmtDay = (d) =>
  `${d.getFullYear()}.${pad2(d.getMonth() + 1)}.${pad2(d.getDate())} (${WD[d.getDay()]})`
const hhmm = (d) => `${pad2(d.getHours())}:${pad2(d.getMinutes())}`
const dayText = (n) =>
  n == null ? 'DAY ???' : n < 1 ? 'PRE-OBS.' : `DAY ${String(n).padStart(3, '0')}`
const utcDay = (d) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000

/* ── 이동 (리디자인 STEP 7-B) ── */
const SCROLL_OFFSET = 112   // 위쪽 HUD 바 아래로 맞춤 (px)

function scrollToEl(el, immediate = false) {
  if (!el) return
  const lenis = getLenis()
  if (lenis) {
    lenis.resize()   // 글이 막 그려졌으면 Lenis가 아는 페이지 길이가 짧을 수 있음
    lenis.scrollTo(el, { offset: -SCROLL_OFFSET, immediate, force: true })
  }
  else {
    const y = el.getBoundingClientRect().top + window.scrollY - SCROLL_OFFSET
    window.scrollTo({ top: y, behavior: immediate ? 'auto' : 'smooth' })
  }
}
function scrollToEdge(bottom) {
  const lenis = getLenis()
  const y = bottom ? document.documentElement.scrollHeight : 0
  if (lenis) {
    lenis.resize()
    lenis.scrollTo(y, { force: true })
  }
  else window.scrollTo({ top: y, behavior: 'smooth' })
}

/* 이스터에그 E: 찾기 창에 이 날짜를 치면 기록 대신 이 문구 (DAY 0 = 2024.10.22도 같음)
   \u00a0 = 줄이 바뀌지 않는 띄어쓰기 ('개체 02'가 두 줄로 갈라지지 않게)
   그날 실제 기록이 있으면 문구를 띄우고 그 기록으로도 이동 */
const UNFILED = {
  '2000-01-17': '기록 이전. 관찰자 기록은 관찰 대상이 아님.',
  '2000-04-29': '기록 없음. 해당 일자 일과 변동 1건 — 사유 기재 없음.',
  '2013-03-04': '개체\u00a002 최초 식별. 좌석: 대각선 후방. 기록 미존재.',
  '2013-06-27': '강우. 우산 1, 인원 2. 우측 어깨 젖음 — 허용 범위.',
  '2016-02-12': '기록 중단.',
  '2024-10-22': 'DAY 000. 입국 항공편 도착 예정 시각 확인 15:05. 개체\u00a002 재식별. 기록 재개.',
}

/* 찾기 입력 → { n } (DAY 번호) 또는 { key } (날짜 'YYYY-MM-DD'), 못 읽으면 null
   'D-1'만은 DAY 1이 아니라 'DAY 001 하루 전' (이스터에그 E)
   412 · DAY 412 · D-412 · 2025.03.01 · 2025-3-1 · 25.03.01 */
function parseFind(raw) {
  const t = raw.trim().toLowerCase()
  if (/^d\s*-\s*1$/.test(t)) return { n: 0 }
  const day = t.match(/^(?:day|d)?\s*-?\s*(\d{1,4})$/)
  if (day) return { n: Number(day[1]) }
  const date = t.match(/^(\d{2}|\d{4})[.\-/ ](\d{1,2})[.\-/ ](\d{1,2})\.?$/)
  if (date) {
    const y = date[1].length === 2 ? 2000 + Number(date[1]) : Number(date[1])
    return { key: `${y}-${pad2(Number(date[2]))}-${pad2(Number(date[3]))}` }
  }
  return null
}

/* 열람 코드로 연 기록을 잠긴 자리에 바꿔 끼움 */
function merge(rows, opened) {
  const map = new Map(opened.filter((p) => p.section === 'logs').map((p) => [p.id, p]))
  return rows.map((r) => (r.locked && map.has(r.id) ? { ...map.get(r.id), unlocked: true } : r))
}

function Swatches({ subjects }) {
  if (!subjects?.length) return null
  return (
    <span className="rf-log__sw">
      {subjects.map((s) => (
        <i key={s} className={`rf-log__swi rf-log__swi--${s}`} title={s} />
      ))}
    </span>
  )
}

/* ── 메모: 기록 아래 펼침 (잠긴 메모는 그 메모의 비밀번호로) ── */
function MemoPanel({ stub, label, owner }) {
  const [state, setState] = useState({ kind: 'loading' }) // loading | open | locked | failed
  const [pass, setPass] = useState('')
  const [status, setStatus] = useState('idle')
  const [attempts, setAttempts] = useState(0)
  const busy = status === 'busy'

  useEffect(() => {
    let alive = true
    ;(async () => {
      if (!(owner || !stub.locked || savedPass(stub.id))) return setState({ kind: 'locked' })
      const r = await openAttachment(stub.id)
      if (!alive) return
      if (r.ok) setState({ kind: 'open', item: r.item })
      else if (r.reason === 'denied') {
        forgetPass(stub.id)
        setState({ kind: 'locked' })
      } else setState({ kind: 'failed' })
    })()
    return () => {
      alive = false
    }
  }, [stub.id, stub.locked, owner])

  const submit = async (e) => {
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
    setState({ kind: 'open', item: r.item })
  }

  const html = useMemo(
    () => (state.kind === 'open' ? sanitizeHtml(state.item.body) : ''),
    [state],
  )

  return (
    <div className="rf-memo" id={`rf-memo-${stub.id}`} role="region" aria-label={label}>
      <div className="rf-memo__head">
        <span className="rf-label rf-mono">{label}</span>
        {state.kind === 'open' && state.item.title && (
          <b className="rf-memo__title">{state.item.title}</b>
        )}
      </div>

      {state.kind === 'loading' && (
        <p className="rf-label rf-logs__blink">{stub.locked ? 'Verifying…' : 'Retrieving…'}</p>
      )}
      {state.kind === 'failed' && (
        <p className="rf-label rf-log__msg is-alert">Retrieval failed — try again.</p>
      )}
      {state.kind === 'open' &&
        (html ? (
          <div className="rf-html rf-memo__body" dangerouslySetInnerHTML={{ __html: html }} />
        ) : (
          <p className="rf-label">—</p>
        ))}
      {state.kind === 'locked' && (
        <form className="rf-log__unlock" onSubmit={submit} noValidate>
          {stub.hint && (
            <p className="rf-label rf-mono rf-memo__hint">
              Hint — <span>{stub.hint}</span>
            </p>
          )}
          <input
            className="rf-log__input"
            type="password"
            autoComplete="off"
            spellCheck="false"
            placeholder="Passphrase"
            aria-label={`Passphrase for ${label}`}
            autoFocus
            value={pass}
            onChange={(e) => {
              setPass(e.target.value)
              if (status === 'error') setStatus('idle')
            }}
          />
          <button type="submit" className="rf-label rf-log__go" disabled={busy || !pass}>
            {busy ? 'Verifying…' : 'Open →'}
          </button>
          <span
            className={`rf-label rf-log__msg${status === 'error' ? ' is-alert' : ''}`}
            role="status"
            aria-live="polite"
          >
            {status === 'error'
              ? `Access denied · attempt ${pad2(attempts)}`
              : 'This memo has its own passphrase. The access code does not open it.'}
          </span>
        </form>
      )}
    </div>
  )
}

/* ── 첨부 줄: [Log 01 제목] [Memo 01] ── */
/* items: orderDay() 결과 [{ a, label }] — 그날 기록들의 첨부를 모은 것 */
function Attachments({ items, owner }) {
  const [open, setOpen] = useState(null) // 펼친 메모 id
  if (!items?.length) return null

  const opened = items.find((x) => x.a.id === open)

  const name = (a) => {
    if (a.title_hidden && !owner) return <span className="rf-att__redact">[Classified]</span>
    if (a.title) return <span className="rf-att__name">{a.title}</span>
    return a.kind === 'note' ? <span className="rf-att__name is-dim">(Untitled)</span> : null
  }
  const tags = (a) => (
    <>
      {a.locked && <i className="rf-att__tag">Locked</i>}
      {owner && a.title_hidden && <i className="rf-att__tag">Title hidden</i>}
    </>
  )

  return (
    <div className="rf-att">
      <ul className="rf-att__row" aria-label="Attachments">
        {items.map(({ a, label }) => (
          <li key={a.id}>
            {a.kind === 'note' ? (
              <TLink to={`/logs/note/${a.id}`} className="rf-att__chip">
                <b>{label}</b>
                {name(a)}
                {tags(a)}
                <span aria-hidden="true">↗</span>
              </TLink>
            ) : (
              <button
                type="button"
                className={`rf-att__chip${open === a.id ? ' is-on' : ''}`}
                aria-expanded={open === a.id}
                aria-controls={`rf-memo-${a.id}`}
                onClick={() => setOpen((v) => (v === a.id ? null : a.id))}
              >
                <b>{label}</b>
                {name(a)}
                {tags(a)}
                <span aria-hidden="true">{open === a.id ? '−' : '+'}</span>
              </button>
            )}
          </li>
        ))}
      </ul>
      {opened && (
        <MemoPanel key={opened.a.id} stub={opened.a} label={opened.label} owner={owner === true} />
      )}
    </div>
  )
}

/* ── 주인: 이 날짜에 글 로그·메모 붙이기 (날짜 자리가 없으면 만듦) ── */
function DayAdd({ dateKey, holder }) {
  const go = useGo()
  const [busy, setBusy] = useState(false)
  const back = encodeURIComponent(`/logs?at=${holder?.id ?? ''}`)

  const add = async (kind) => {
    if (busy) return
    setBusy(true)
    try {
      // 화면이 기억하는 날짜 자리는 이미 지워졌을 수 있으니 늘 새로 찾음 (없으면 만듦)
      const id = await ensureDayHolder(dateKey)
      go(`/admin/logs/${id}/attach/new?kind=${kind}&from=${encodeURIComponent(`/logs?at=${id}`)}`)
    } catch (err) {
      console.warn('[RF-01] day holder failed:', err)
      setBusy(false)
    }
  }

  return (
    <p className="rf-label rf-day__add">
      <button type="button" onClick={() => add('note')} disabled={busy}>+ Log</button>
      <button type="button" onClick={() => add('memo')} disabled={busy}>+ Memo</button>
      {holder && (
        <TLink to={`/admin/logs/${holder.id}?from=${back}`} className="rf-day__holder">
          Date holder #{pad4(holder.id)}
        </TLink>
      )}
    </p>
  )
}

/* ── 공개(또는 열린) 기록 ── */
function Entry({ r, owner, hit }) {
  const d = when(r)
  const long = (r.body ?? '').length > LONG
  const [open, setOpen] = useState(!long)
  const classified = r.access === 'classified'

  return (
    <article className={`rf-log${hit ? ' is-target' : ''}`} id={`log-${r.id}`}>
      <header className="rf-log__head">
        <span className="rf-log__time">{hhmm(d)}</span>
        <span className="rf-label rf-mono">#{pad4(r.id)}</span>
        <Swatches subjects={r.subjects} />
        {classified && (
          <span className="rf-log__flag">
            Classified · {r.unlocked ? 'clearance granted' : 'owner view'}
          </span>
        )}
      </header>

      {r.title && <h3 className="rf-log__title">{r.title}</h3>}

      <p className={`rf-log__body${open ? '' : ' is-clamped'}`}>{r.body}</p>

      <div className="rf-log__foot">
        {long && (
          <button type="button" className="rf-label rf-log__more" onClick={() => setOpen((v) => !v)}>
            {open ? 'Collapse ↑' : 'Continue record ↓'}
          </button>
        )}
        {owner === true && (
          <TLink
            to={`/admin/logs/${r.id}?from=${encodeURIComponent(window.location.pathname + window.location.search)}`}
            className="rf-label rf-log__edit"
          >
            Edit →
          </TLink>
        )}
      </div>
    </article>
  )
}

/* ── 잠긴 기록 ── */
function LockedEntry({ r, onUnlock }) {
  const d = when(r)
  const [form, setForm] = useState(false)
  const [code, setCode] = useState('')
  const [status, setStatus] = useState('idle') // idle | busy | error
  const [attempts, setAttempts] = useState(0)
  const busy = status === 'busy'

  const submit = async (e) => {
    e.preventDefault()
    if (busy || !code.trim()) return
    setStatus('busy')
    const ok = await onUnlock(code.trim())
    if (!ok) {
      setAttempts((n) => n + 1)
      setStatus('error')
      setCode('')
    }
    // 성공하면 이 칸은 열린 기록으로 바뀜
  }

  return (
    <article className="rf-log rf-log--locked" id={`log-${r.id}`}>
      <header className="rf-log__head">
        <span className="rf-log__time">{hhmm(d)}</span>
        <span className="rf-log__seal">[Classified]</span>
        <span className="rf-label rf-mono">{classifiedCode(r.id)}</span>
      </header>

      <div className="rf-log__redact" aria-label="Redacted">
        <span style={{ width: '92%' }} />
        <span style={{ width: '78%' }} />
        <span style={{ width: '46%' }} />
      </div>

      {!form ? (
        <button type="button" className="rf-label rf-log__req" onClick={() => setForm(true)}>
          Request access →
        </button>
      ) : (
        <form className="rf-log__unlock" onSubmit={submit} noValidate>
          <input
            className="rf-log__input"
            type="password"
            autoComplete="off"
            spellCheck="false"
            placeholder="Access code"
            aria-label="Access code"
            value={code}
            onChange={(e) => {
              setCode(e.target.value)
              if (status === 'error') setStatus('idle')
            }}
          />
          <button type="submit" className="rf-label rf-log__go" disabled={busy || !code.trim()}>
            {busy ? 'Verifying…' : 'Submit →'}
          </button>
          <span
            className={`rf-label rf-log__msg${status === 'error' ? ' is-alert' : ''}`}
            role="status"
            aria-live="polite"
          >
            {status === 'error'
              ? `Access denied · attempt ${pad2(attempts)}`
              : 'Attempts are logged.'}
          </span>
        </form>
      )}
    </article>
  )
}

export default function Logs() {
  const { loading, user, owner } = useAuth()
  const userId = user?.id ?? null

  const [rows, setRows] = useState(null) // null = 불러오는 중
  const [failed, setFailed] = useState(false)
  const [params, setParams] = useSearchParams()

  const [attach, setAttach] = useState(() => new Map()) // 기록 id → 첨부 목록
  const rawS = params.get('s')
  const rawK = params.get('k')
  const kindFilter = rawK === 'note' || rawK === 'memo' ? rawK : null
  const at = Number(params.get('at')) || null   // 글 로그에서 돌아올 때: 이 기록으로
  const filter = FILTERS.some((f) => f.id === rawS) ? rawS : 'all'
  const desc = params.get('o') === 'desc'

  const setParam = (key, value) => {
    const next = new URLSearchParams(params)
    if (value) next.set(key, value)
    else next.delete(key)
    setParams(next, { replace: true })
  }

  /* 불러오기 (+ 이 탭에서 코드를 맞힌 적 있으면 자동으로 열기) */
  useEffect(() => {
    if (loading) return
    let alive = true
    setFailed(false)
    ;(async () => {
      try {
        let r = await fetchSection('logs')
        const code = savedCode()
        if (code && r.some((x) => x.locked)) {
          const u = await unlockClassified(code)
          if (u.ok) r = merge(r, u.posts)
        }
        // 첨부 목록 (실패해도 기록은 보여줌)
        const a = await fetchAttachmentStubs().catch((err) => {
          console.warn('[RF-01] attachments unavailable:', err)
          return new Map()
        })
        if (alive) {
          setAttach(a)
          setRows(r)
        }
      } catch (err) {
        console.warn('[RF-01] logs unavailable:', err)
        if (alive) {
          setRows([])
          setFailed(true)
        }
      }
    })()
    return () => {
      alive = false
    }
  }, [loading, userId])

  /* 처음 열 때 DAY 001(없으면 그 뒤 첫 기록) 자리에서 시작. 필터·순서를 바꿔도 다시 맞춤 */
  const [target, setTarget] = useState(null)   // 잠깐 강조할 묶음 key
  const [hitLog, setHitLog] = useState(null)   // 잠깐 강조할 기록 id
  const [find, setFind] = useState('')
  const [findMsg, setFindMsg] = useState(null) // { text, alert }
  const [findOpen, setFindOpen] = useState(false)
  const railRef = useRef(null)
  const findRef = useRef(null)
  const anchoredFor = useRef(null)
  /* 처음 들어올 때: 시작 위치(DAY 001)로 옮길 때까지 화면을 숨겨 둠 → 맨 위가 잠깐 보였다 튀지 않게 */
  const [settled, setSettled] = useState(false)

  const startGroup = (list) =>
    list.find((g) => g.n === 1) ??
    [...list].filter((g) => g.n != null && g.n >= 1).sort((a, b) => a.n - b.n)[0] ??
    null

  const unlock = async (code) => {
    const r = await unlockClassified(code)
    if (!r.ok) return false
    setRows((list) => merge(list ?? [], r.posts))
    // 열린 기록의 첨부도 이제 보임
    fetchAttachmentStubs()
      .then(setAttach)
      .catch(() => {})
    return true
  }

  const stats = useMemo(() => {
    const c = { all: 0, yeon: 0, evie: 0, classified: 0, first: null, last: null }
    for (const r of rows ?? []) {
      if (isHolder(r)) continue   // 날짜 자리는 기록으로 안 셈
      c.all += 1
      if (r.locked || r.access === 'classified') c.classified += 1
      if (!r.locked) for (const s of r.subjects ?? []) if (s in c) c[s] += 1
      const n = dayNumber(when(r).toISOString())
      if (n != null && n >= 1) {
        c.first = c.first == null ? n : Math.min(c.first, n)
        c.last = c.last == null ? n : Math.max(c.last, n)
      }
    }
    return c
  }, [rows])

  /* 날짜별 묶음 */
  const groups = useMemo(() => {
    if (!rows) return []
    let shown =
      filter === 'all' ? rows : rows.filter((r) => !r.locked && r.subjects?.includes(filter))
    const list = [...shown].sort((a, b) => (when(a) - when(b)) * (desc ? -1 : 1))
    const out = []
    for (const r of list) {
      const d = when(r)
      const key = dateKey(d)
      let g = out[out.length - 1]
      if (!g || g.key !== key) {
        g = { key, date: d, n: dayNumber(d.toISOString()), items: [] }
        out.push(g)
      }
      g.items.push(r)
    }
    // 그날 첨부 (날짜 기준) + 첨부 종류로 거르기
    for (const g of out) {
      g.files = orderDay(g.items.filter((r) => !r.locked).map((r) => attach.get(r.id)))
      g.entries = g.items.filter((r) => !isHolder(r))
    }
    // 빈 날짜 자리만 남은 날은 방문자에게 안 보임
    const live = out.filter((g) => g.entries.length || g.files.length || owner === true)
    return kindFilter ? live.filter((g) => g.files.some((x) => x.a.kind === kindFilter)) : live
  }, [rows, filter, desc, kindFilter, attach, owner])

  /* 종류별 첨부가 붙은 기록 수 */
  const kindCount = useMemo(() => {
    const c = { note: 0, memo: 0 }
    for (const list of attach.values()) for (const a of list) c[a.kind] += 1
    return c
  }, [attach])

  useLayoutEffect(() => {
    if (!rows) return
    if (groups.length === 0) {
      setSettled(true)
      return
    }
    const sig = `${filter}-${desc}-${kindFilter}`
    if (anchoredFor.current === sig) return
    anchoredFor.current = sig
    if (at) setParam('at', null)   // 한 번 쓰고 주소에서 뺌
    const atGroup = at ? groups.find((x) => x.items.some((r) => r.id === at)) : null
    if (atGroup) {
      // 글 로그에서 돌아옴: 그날로 (첨부는 날짜 칸에 있음)
      setTarget(atGroup.key)
      scrollToEl(document.getElementById(`day-${atGroup.key}`), true)
      setSettled(true)
      return
    }
    // 화면에 그리기 전에 바로 이동 (useLayoutEffect)
    const g = startGroup(groups)
    if (g) scrollToEl(document.getElementById(`day-${g.key}`), true)
    setSettled(true)
  }, [rows, groups, filter, desc, kindFilter]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!hitLog) return
    const t = setTimeout(() => setHitLog(null), 2400)
    return () => clearTimeout(t)
  }, [hitLog])

  /* 강조는 잠깐만 */
  useEffect(() => {
    if (!target) return
    const t = setTimeout(() => setTarget(null), 2400)
    return () => clearTimeout(t)
  }, [target])

  /* 찾기 창: 열면 입력칸에 바로 커서 / Esc·바깥 누르면 닫힘 / '/' 키로 열기 */
  useEffect(() => {
    if (findOpen) findRef.current?.focus()
  }, [findOpen])
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape' && findOpen) setFindOpen(false)
      const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) || e.target.isContentEditable
      if (e.key === '/' && !findOpen && !typing && !e.metaKey && !e.ctrlKey) {
        e.preventDefault()
        setFindOpen(true)
      }
    }
    const onDown = (e) => {
      if (findOpen && railRef.current && !railRef.current.contains(e.target)) setFindOpen(false)
    }
    window.addEventListener('keydown', onKey)
    window.addEventListener('pointerdown', onDown)
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('pointerdown', onDown)
    }
  }, [findOpen])

  const goTo = (g) => {
    if (!g) return
    setTarget(g.key)
    scrollToEl(document.getElementById(`day-${g.key}`))
  }

  const onFind = (e) => {
    e.preventDefault()
    const q = parseFind(find)
    if (!q) {
      setFindMsg({ text: 'Format: DAY 412 · 2025.03.01', alert: true })
      return
    }
    // 찾는 날 (utc 일 번호)
    const wantN = q.n ?? null
    const wantUtc =
      q.key != null
        ? utcDay(new Date(`${q.key}T00:00:00`))
        : utcDay(new Date(`${DAY_ONE}T00:00:00`)) + wantN - 1
    const label = q.n != null ? dayText(q.n) : q.key.replaceAll('-', '.')
    const exact = groups.find((g) => utcDay(g.date) === wantUtc)
    // E: 기록 밖의 날들
    const wantDate = new Date(`${DAY_ONE}T00:00:00`)
    wantDate.setDate(wantDate.getDate() + (q.n != null ? q.n - 1 : 0))
    const egg = UNFILED[q.key ?? dateKey(wantDate)]
    if (egg) {
      setFindMsg({ text: egg, egg: true })
      if (exact) goTo(exact)
      return
    }
    if (exact) {
      setFindMsg({ text: `${label} — located`, alert: false })
      return goTo(exact)
    }
    // 그날 기록이 없으면 가장 가까운 날
    let best = null
    for (const g of groups) {
      const dist = Math.abs(utcDay(g.date) - wantUtc)
      if (!best || dist < best.dist) best = { g, dist }
    }
    if (!best) return setFindMsg({ text: 'No records.', alert: true })
    setFindMsg({
      text: `${label} — unrecorded · nearest ${dayText(best.g.n)} (${fmtDay(best.g.date)})`,
      alert: false,
    })
    goTo(best.g)
  }

  const span =
    stats.first != null
      ? `${dayText(stats.first)} — ${dayText(stats.last)}`
      : '—'

  return (
    <main className={`rf-logs${settled ? '' : ' is-settling'}`}>
      <div className="rf-logs__top">
        <span className="rf-label">(06) Notes</span>
        <span className="rf-label">
          RF-01 / DAY 001 = {DAY_ONE ? DAY_ONE.replaceAll('-', '.') : 'unset'}
        </span>
      </div>
      <h1 className="rf-display rf-logs__title">Research logs</h1>

      <div className="rf-logs__bar">
        <div className="rf-logs__filter" role="group" aria-label="Filter by subject">
          {FILTERS.map((f) => (
            <button
              key={f.id}
              type="button"
              className={`rf-logs__opt${filter === f.id ? ' is-on' : ''}`}
              aria-pressed={filter === f.id}
              onClick={() => setParam('s', f.id === 'all' ? null : f.id)}
            >
              {f.code && <i className={`rf-log__swi rf-log__swi--${f.id}`} aria-hidden="true" />}
              <span>{f.code ? `${f.code} ${f.label}` : f.label}</span>
              <small>{rows ? `(${pad2(stats[f.id])})` : '(··)'}</small>
            </button>
          ))}
        </div>

        <div className="rf-logs__filter rf-logs__filter--kind" role="group" aria-label="Filter by attachment">
          {KIND_FILTERS.map((f) => (
            <button
              key={f.label}
              type="button"
              className={`rf-logs__opt${kindFilter === f.id ? ' is-on' : ''}`}
              aria-pressed={kindFilter === f.id}
              onClick={() => setParam('k', f.id)}
            >
              <span>{f.label}</span>
              {f.id && <small>{rows ? `(${pad2(kindCount[f.id])})` : '(··)'}</small>}
            </button>
          ))}
        </div>

        <button
          type="button"
          className="rf-label rf-logs__order"
          onClick={() => setParam('o', desc ? null : 'desc')}
        >
          {desc ? 'Latest first ↑' : 'Chronological ↓'}
        </button>
      </div>

      <p className="rf-label rf-mono rf-logs__stats">
        Entries {rows ? pad2(stats.all) : '··'} · Classified {rows ? pad2(stats.classified) : '··'} ·
        Span {rows ? span : '··'}
      </p>

      {rows === null ? (
        <p className="rf-label rf-logs__state rf-logs__blink">Retrieving observations…</p>
      ) : groups.length === 0 ? (
        <p className={`rf-label rf-logs__state${failed ? ' is-alert' : ''}`}>
          {failed
            ? 'Retrieval failed — reload to retry.'
            : kindFilter
              ? `No entries with ${kindFilter === 'note' ? 'logs' : 'memos'} attached.`
              : filter === 'all'
              ? 'No observations recorded.'
              : 'No observations for this subject.'}
        </p>
      ) : (
        <div className="rf-logs__list" key={`${filter}-${desc}-${kindFilter}`}>
          {groups.map((g, gi) => {
            const prev = groups[gi - 1]
            const gap = prev ? Math.abs(utcDay(g.date) - utcDay(prev.date)) - 1 : 0
            const pre = g.n != null && g.n < 1

            return (
              <div key={g.key} className="rf-logs__chunk" style={{ '--i': Math.min(gi, 8) }}>
                {gap > 0 && (
                  <div className="rf-gap" aria-label={`${gap} days unrecorded`}>
                    <span className="rf-label rf-mono">
                      — {pad2(gap)} day{gap > 1 ? 's' : ''} unrecorded —
                    </span>
                  </div>
                )}

                <section
                  className={`rf-day${pre ? ' is-pre' : ''}${target === g.key ? ' is-target' : ''}`}
                  aria-label={dayText(g.n)}
                  id={`day-${g.key}`}
                >
                  <div className="rf-day__stamp">
                    <b>{dayText(g.n)}</b>
                    <span className="rf-label rf-mono">{fmtDay(g.date)}</span>
                    <span className="rf-label rf-mono rf-day__count">
                      {g.entries.length
                        ? `${pad2(g.entries.length)} entr${g.entries.length > 1 ? 'ies' : 'y'}`
                        : 'No entry'}
                      {g.files.length > 0 && ` · ${pad2(g.files.length)} file${g.files.length > 1 ? 's' : ''}`}
                    </span>
                  </div>

                  <div className="rf-day__entries">
                    {/* 그날 첨부 (글 로그 · 메모) */}
                    {(g.files.length > 0 || owner === true) && (
                      <div className={`rf-day__files${g.entries.length ? '' : ' is-only'}`}>
                        <Attachments key={`${g.key}-${g.files.length}`} items={g.files} owner={owner === true} />
                        {owner === true && <DayAdd dateKey={g.key} holder={g.items.find(isHolder)} />}
                      </div>
                    )}
                    {g.entries.map((r) =>
                      r.locked ? (
                        <LockedEntry key={`c-${r.id}`} r={r} onUnlock={unlock} />
                      ) : (
                        <Entry key={r.id} r={r} owner={owner} hit={hitLog === r.id} />
                      ),
                    )}
                  </div>
                </section>
              </div>
            )
          })}
        </div>
      )}

      <p className="rf-label rf-logs__foot">
        Times recorded in local time. Unrecorded intervals are not errors.
      </p>

      {/* 맨 위 · DAY 001 · 맨 아래 (화면에 고정 → body에 그림) */}
      {rows &&
        groups.length > 0 &&
        createPortal(
          <nav className="rf-logs__rail" aria-label="Jump" ref={railRef}>
            <button
              type="button"
              className={`rf-logs__railfind${findOpen ? ' is-on' : ''}`}
              onClick={() => setFindOpen((v) => !v)}
              aria-expanded={findOpen}
              aria-controls="rf-logs-findbox"
              aria-label="Locate a day"
              title="Locate (/)"
            >
              ⌕<span>Find</span>
            </button>

            {/* DAY·날짜로 찾기 (버튼 왼쪽으로 펼쳐짐) */}
            <form
              id="rf-logs-findbox"
              className={`rf-logs__find${findOpen ? ' is-open' : ''}`}
              onSubmit={onFind}
              role="search"
              noValidate
              aria-hidden={!findOpen}
            >
              <div className="rf-logs__findrow">
                <label className="rf-label" htmlFor="rf-logs-find">Locate</label>
                <input
                  ref={findRef}
                  id="rf-logs-find"
                  className="rf-logs__findin rf-mono"
                  type="text"
                  autoComplete="off"
                  spellCheck="false"
                  placeholder="DAY 412 · 2025.03.01"
                  value={find}
                  tabIndex={findOpen ? 0 : -1}
                  onChange={(e) => {
                    setFind(e.target.value)
                    if (findMsg) setFindMsg(null)
                  }}
                />
                <button
                  type="submit"
                  className="rf-label rf-logs__findgo"
                  tabIndex={findOpen ? 0 : -1}
                  disabled={!find.trim()}
                >
                  Go →
                </button>
              </div>
              <span
                className={`rf-label rf-mono rf-logs__findmsg${findMsg?.alert ? ' is-alert' : ''}${findMsg?.egg ? ' is-egg' : ''}`}
                role="status"
                aria-live="polite"
              >
                {findMsg?.text ?? 'Enter a DAY number or a date.'}
              </span>
            </form>

            <button type="button" onClick={() => scrollToEdge(false)} aria-label="Top of records">
              ↑<span>Top</span>
            </button>
            <button
              type="button"
              onClick={() => goTo(startGroup(groups))}
              aria-label="Jump to DAY 001"
              disabled={!startGroup(groups)}
            >
              D<span>001</span>
            </button>
            <button type="button" onClick={() => scrollToEdge(true)} aria-label="End of records">
              ↓<span>End</span>
            </button>
          </nav>,
          document.body,
        )}
    </main>
  )
}