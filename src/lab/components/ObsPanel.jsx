import { useEffect, useRef, useState } from 'react'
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

/* hover: 접시에서 커서가 올라간 액체의 상태 (readStatus 결과) 또는 null
   alert: 커서와 상관없이 잠깐 바뀐 상태 (이스터에그 DEVIATION) 또는 null */
export default function ObsPanel({ selected = null, hover = null, alert = null }) {
  const counts = useCounts()

  /* 폰: 아래에서 올라오는 시트. 접힘(이름 줄만) ↔ 펼침 (PC에서는 안 씀) */
  const [open, setOpen] = useState(false)
  useEffect(() => setOpen(false), [selected])   // 페이지가 바뀌면 접음

  /* 뒤 어둠막: 메뉴를 누르면 시트는 바로 내려가고, 어둠막은 새 페이지가 올 때까지 남았다가 천천히 걷힘 */
  const [leaving, setLeaving] = useState(false)  // 다른 페이지로 가는 중
  useEffect(() => setLeaving(false), [selected])
  const [veil, setVeil] = useState('off')        // off | on | out
  const [dragging, setDragging] = useState(false) // 손잡이를 끄는 중
  const [handVeil, setHandVeil] = useState(false) // 어둠막 진하기를 손가락이 정함 (끌기 뒤 걷힐 때까지)
  const dim = open || leaving || dragging
  useEffect(() => {
    if (dim) {
      setVeil('on')
      return
    }
    setVeil((v) => (v === 'on' ? 'out' : v))
    const t = setTimeout(() => {
      setVeil((v) => (v === 'out' ? 'off' : v))
      setHandVeil(false)
    }, 620)
    return () => clearTimeout(t)
  }, [dim])
  useEffect(() => {
    if (!open) return
    const onKey = (e) => e.key === 'Escape' && setOpen(false)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open])

  /* 폰: 손잡이 줄을 손가락으로 끌어 올리고 내리기.
     끄는 동안은 본문 높이를 손가락에 붙이고, 놓으면 빠르기·높이로 열지 접을지 정함.
     거의 안 움직였으면 그냥 누르기(열고 닫기)로 둠 */
  const bodyRef = useRef(null)
  const veilRef = useRef(null)
  const peekRef = useRef(null)

  // iPhone Safari는 touch-action만으로는 손잡이 위 세로 끌기를 페이지 스크롤로 가져감 → touchmove를 직접 막음
  useEffect(() => {
    const el = peekRef.current
    if (!el) return
    const stop = (e) => e.cancelable && e.preventDefault()
    el.addEventListener('touchmove', stop, { passive: false })
    return () => el.removeEventListener('touchmove', stop)
  }, [])
  const drag = useRef(null)
  const skipClick = useRef(false)

  const onDown = (e) => {
    if (!window.matchMedia('(max-width: 820px)').matches) return
    if (e.pointerType === 'mouse' && e.button !== 0) return
    skipClick.current = false          // 지난 끌기 뒤에 click이 안 왔어도 이번 누르기는 살림
    const body = bodyRef.current
    if (!body) return
    const peek = e.currentTarget.getBoundingClientRect().height
    // 다 펼친 높이: 접혀 있으면 목록 칸이 줄어 있으므로 칸마다 원래 높이를 더함 (+ 테두리)
    const full = [...body.children].reduce((sum, c) => sum + c.scrollHeight, 0) + 2
    const max = Math.min(full, window.innerHeight - 72 - peek)
    drag.current = {
      id: e.pointerId,
      y0: e.clientY,
      h0: body.getBoundingClientRect().height,
      h: 0,
      max,
      moved: false,
      lastY: e.clientY,
      lastT: e.timeStamp,
      v: 0,
    }
    e.currentTarget.setPointerCapture?.(e.pointerId)
  }

  const onMove = (e) => {
    const d = drag.current
    if (!d || d.id !== e.pointerId) return
    const dy = d.y0 - e.clientY   // 위로 끌면 +
    if (!d.moved) {
      if (Math.abs(dy) < 6) return
      d.moved = true
      setDragging(true)
      setHandVeil(true)
    }
    let h = d.h0 + dy
    // 끝을 넘으면 고무줄처럼 1/4만 따라옴: 본문은 내용보다 커질 수 없으니 시트 전체를 위로 띄움
    const over = h > d.max ? (h - d.max) * 0.25 : 0
    if (h > d.max) h = d.max
    if (h < 0) h = 0
    d.h = h
    const panel = e.currentTarget.parentElement
    panel.style.transition = 'none'
    panel.style.transform = over ? `translateY(${-over}px)` : ''
    const dt = e.timeStamp - d.lastT
    if (dt > 0) d.v = 0.7 * ((d.lastY - e.clientY) / dt) + 0.3 * d.v
    d.lastY = e.clientY
    d.lastT = e.timeStamp

    const body = bodyRef.current
    body.style.transition = 'none'
    body.style.maxHeight = `${h}px`
    if (veilRef.current) veilRef.current.style.opacity = String(Math.min(1, h / d.max))
  }

  const onUp = (e) => {
    const d = drag.current
    if (!d || d.id !== e.pointerId) return
    drag.current = null
    if (!d.moved) return               // 그냥 누르기 → onClick이 처리
    skipClick.current = true

    // 빠르게 튕기면 그 방향, 아니면 1/3 넘게 올렸는지로 (멈췄다 놓으면 빠르기 0)
    const v = e.timeStamp - d.lastT > 100 ? 0 : d.v
    // 열려 있던 시트는 1/3만 내려도 접히고, 접혀 있던 시트는 1/3만 올려도 열림
    const startOpen = d.h0 > d.max / 2
    const toOpen = v > 0.35 ? true : v < -0.35 ? false : startOpen ? d.h > (d.max * 2) / 3 : d.h > d.max / 3
    // 고무줄로 떠 있던 시트는 제자리로 튕겨 돌아옴
    const panel = e.currentTarget.parentElement
    if (panel.style.transform) {
      panel.style.transition = 'transform 420ms cubic-bezier(0.22, 1.4, 0.36, 1)'
      panel.style.transform = ''
      setTimeout(() => {
        if (!drag.current) panel.style.transition = ''
      }, 440)
    } else {
      panel.style.transition = ''
    }
    const body = bodyRef.current
    body.style.transition = ''         // CSS 속도로 마저 열리거나 접힘
    body.style.maxHeight = toOpen ? `${d.max}px` : '0px'
    const veilEl = veilRef.current
    if (veilEl && toOpen) {
      veilEl.style.transition = 'opacity 300ms var(--ease-out)'
      veilEl.style.opacity = '1'
    }
    setOpen(toOpen)
    setDragging(false)
    // 다 움직인 뒤 손으로 넣은 높이를 걷어서 CSS(is-open)에 다시 맡김
    setTimeout(() => {
      if (drag.current) return
      body.style.transition = 'none'
      body.style.maxHeight = ''
      void body.offsetHeight
      body.style.transition = ''
    }, 520)
  }

  const here = PAGES.find((p) => p.path === selected)
  const hereName = here ? itemOf(here, counts).name : 'Observation'

  return (
    <>
    <aside className={`rf-panel${open ? ' is-open' : ''}`} aria-label="Observation archive">
      {/* 폰 시트 손잡이 줄 (PC에서는 숨김) */}
      <button
        type="button"
        className="rf-panel__peek"
        ref={peekRef}
        aria-expanded={open}
        aria-controls="rf-panel-body"
        onClick={() => {
          if (skipClick.current) {
            skipClick.current = false
            return
          }
          setOpen((v) => !v)
        }}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
      >
        <span className="rf-panel__peektitle">RAINFROG_01</span>
        <span className="rf-panel__peekhere rf-mono">
          {here ? `${here.no} ${hereName}` : `OBS. ${obsNo()}`}
        </span>
        <span className="rf-panel__peekword rf-mono">
          {open ? 'Close' : `Index (${String(PAGES.length).padStart(2, '0')})`}
        </span>
      </button>

      <div className="rf-panel__body" id="rf-panel-body" ref={bodyRef}>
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
            const st = alert?.id === id ? alert : hover?.id === id ? hover : null
            const on = !!st
            return (
              <li key={id} className={`rf-subject${on ? ' is-on' : ''}`} data-subject={id}>
                <i className={`rf-subject__swatch rf-subject__swatch--${id}`} aria-hidden="true" />
                <span className="rf-subject__code rf-mono">({t.code})</span>
                <span className="rf-subject__state">
                  {on ? (
                    <span className="rf-mono">: {st.short || st.label}</span>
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
        ref={veilRef}
        className={`rf-sheet-veil${handVeil ? ' is-hand' : ''}${veil === 'out' ? ' is-out' : ''}`}
        onClick={() => setOpen(false)}
        aria-hidden="true"
      />
    )}
    </>
  )
}
