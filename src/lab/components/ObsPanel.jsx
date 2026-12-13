import { useEffect, useState } from 'react'
import { PAGES, TLink } from '../Layout.jsx'
import { useCounts, countLabel } from '../data/api.js'
import { STATUS } from '../data/status.js'

/* ──────────────────────────────────────────────
   오른쪽 유리 패널: 이름 · 샘플 목록(메뉴) · 상태값
   ────────────────────────────────────────────── */

/* 메뉴 이름·오른쪽 메타 (Layout의 PAGES를 패널용으로 짧게) */
function itemOf(p, counts) {
  const subject = p.path.match(/^\/subject\/(\d+)$/)
  if (subject) {
    return { name: `Subject ${subject[1]}`, meta: p.title.split('— ')[1] ?? '' }
  }
  return { name: p.title, meta: p.section ? countLabel(p.section, counts) : p.note }
}

/* 관찰 번호: HudFrame이 세션마다 정해 둔 값을 그대로 읽음 */
function obsNo() {
  try {
    const v = sessionStorage.getItem('rf-obs-session')
    return String(Number(v) || 0).padStart(4, '0')
  } catch {
    return '0000'
  }
}

const SUBJECT_IDS = ['yeon', 'evie']

/* hover: 접시에서 커서가 올라간 액체의 상태 (readStatus 결과) 또는 null */
export default function ObsPanel({ selected = null, hover = null }) {
  const counts = useCounts()

  /* 폰: 아래에서 올라오는 시트. 접힘(이름 줄만) ↔ 펼침 (PC에서는 안 씀) */
  const [open, setOpen] = useState(false)
  useEffect(() => setOpen(false), [selected])   // 페이지가 바뀌면 접음

  /* 뒤 어둠막: 메뉴를 누르면 시트는 바로 내려가고, 어둠막은 새 페이지가 올 때까지 남았다가 천천히 걷힘 */
  const [leaving, setLeaving] = useState(false)  // 다른 페이지로 가는 중
  useEffect(() => setLeaving(false), [selected])
  const [veil, setVeil] = useState('off')        // off | on | out
  const dim = open || leaving
  useEffect(() => {
    if (dim) {
      setVeil('on')
      return
    }
    setVeil((v) => (v === 'on' ? 'out' : v))
    const t = setTimeout(() => setVeil((v) => (v === 'out' ? 'off' : v)), 620)
    return () => clearTimeout(t)
  }, [dim])
  useEffect(() => {
    if (!open) return
    const onKey = (e) => e.key === 'Escape' && setOpen(false)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open])

  const here = PAGES.find((p) => p.path === selected)
  const hereName = here ? itemOf(here, counts).name : 'Observation'

  return (
    <>
    <aside className={`rf-panel${open ? ' is-open' : ''}`} aria-label="Observation archive">
      {/* 폰 시트 손잡이 줄 (PC에서는 숨김) */}
      <button
        type="button"
        className="rf-panel__peek"
        aria-expanded={open}
        aria-controls="rf-panel-body"
        onClick={() => setOpen((v) => !v)}
      >
        <span className="rf-panel__peektitle">RAINFROG_01</span>
        <span className="rf-panel__peekhere rf-mono">
          {here ? `${here.no} ${hereName}` : `OBS. ${obsNo()}`}
        </span>
        <span className="rf-panel__peekword rf-mono">
          {open ? 'Close' : `Index (${String(PAGES.length).padStart(2, '0')})`}
        </span>
      </button>

      <div className="rf-panel__body" id="rf-panel-body">
      {/* 이름 */}
      <header className="rf-panel__zone rf-panel__head">
        <h1 className="rf-panel__title">RAINFROG_01</h1>
        <p className="rf-label">
          Observation Archive
          <br />2 Subjects · 1 Anomaly
        </p>
      </header>

      {/* 샘플 목록 = 메뉴 */}
      <nav className="rf-panel__zone rf-panel__samples" aria-label="Index">
        <ol className="rf-samples">
          {PAGES.map((p) => {
            const { name, meta } = itemOf(p, counts)
            const on = selected === p.path
            if (p.soon || p.href) {
              // 바깥 링크 칸 (학회 홈페이지). 준비 중이면 흐리게, 눌리지 않음
              const inner = (
                <>
                  <span className="rf-sample__no rf-mono">{p.no}</span>
                  <span className="rf-sample__name">{name}</span>
                  <span className="rf-sample__meta rf-mono">{p.href ? '↗' : p.note}</span>
                </>
              )
              return (
                <li key={p.path}>
                  {p.href ? (
                    <a href={p.href} target="_blank" rel="noopener noreferrer" className="rf-sample rf-sample--out">
                      {inner}
                    </a>
                  ) : (
                    <span className="rf-sample is-soon" aria-disabled="true" title="In preparation">
                      {inner}
                    </span>
                  )}
                </li>
              )
            }
            return (
              <li key={p.path}>
                <TLink
                  to={p.path}
                  className={`rf-sample${on ? ' is-selected' : ''}`}
                  aria-current={on ? 'page' : undefined}
                  onClick={() => {
                    if (!on) setLeaving(true)   // 어둠막은 새 페이지가 올 때까지
                    setOpen(false)
                  }}
                >
                  <span className="rf-sample__no rf-mono">{p.no}</span>
                  <span className="rf-sample__name">{name}</span>
                  <span className="rf-sample__meta rf-mono">{meta}</span>
                </TLink>
              </li>
            )
          })}
        </ol>
      </nav>

      {/* 상태값 */}
      <footer className="rf-panel__zone rf-panel__status">
        <div className="rf-stat">
          <span className="rf-label">OBS.</span>
          <b className="rf-stat__value rf-mono">{obsNo()}</b>
          <span className="rf-stat__caption">관찰 횟수</span>
        </div>
        <ul className="rf-subjects">
          {SUBJECT_IDS.map((id) => {
            const t = STATUS[id]
            const on = hover?.id === id
            return (
              <li key={id} className={`rf-subject${on ? ' is-on' : ''}`} data-subject={id}>
                <i className={`rf-subject__swatch rf-subject__swatch--${id}`} aria-hidden="true" />
                <span className="rf-subject__code rf-mono">({t.code})</span>
                <span className="rf-subject__state">
                  {on ? (
                    <span className="rf-mono">: {hover.label}</span>
                  ) : (
                    t.name
                  )}
                </span>
              </li>
            )
          })}
        </ul>
      </footer>
      </div>
    </aside>

    {/* 폰: 펼쳤을 때 뒤를 살짝 덮고, 누르면 접힘 */}
    {veil !== 'off' && (
      <div
        className={`rf-sheet-veil${veil === 'out' ? ' is-out' : ''}`}
        onClick={() => setOpen(false)}
        aria-hidden="true"
      />
    )}
    </>
  )
}
