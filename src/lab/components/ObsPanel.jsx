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

  return (
    <aside className="rf-panel" aria-label="Observation archive">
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
            return (
              <li key={p.path}>
                <TLink
                  to={p.path}
                  className={`rf-sample${on ? ' is-selected' : ''}`}
                  aria-current={on ? 'page' : undefined}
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
    </aside>
  )
}
