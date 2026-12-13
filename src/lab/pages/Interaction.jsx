import { useEffect, useRef, useState } from 'react'
import { DOC, ENTRIES } from '../data/interaction.js'
import './interaction.css'

/* ==========================================================
   RF-01 / 03. INTERACTION — 서예온의 관찰일지 (④, 2026-12-13 재작성)
   가운데 한 줄 = 예온의 기록. 바깥 여백 = 작성자 불명의 메모(이비).
   - 본문은 처음부터 다 보임 (읽는 글이라 움직이지 않음)
   - 여백 메모만 펜으로 쓰듯 한 글자씩. 첫 스크롤 전에는 아무것도 쓰지 않음,
     그 뒤에는 메모가 화면 위쪽 70% 안에 들어왔을 때 씀
   - {{ }} 부분은 예온이 검게 지운 줄: 누르면 잠깐 보였다가 다시 지워짐
   이스터에그: 우산(기울이면 여백 메모 하나 더) · 개구리(폴짝) ·
              네잎클로버(처리 보류 → 보관 중) · 분류 칸(측정 오차를 썼다가 지움)
   ========================================================== */

const CH_MS = 55          // 여백 메모 한 글자
const NOTE_GAP_MS = 500   // 메모와 메모 사이
const REDACT_MS = 3600    // 지운 줄이 보이는 시간
const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

/* 첫 스크롤(휠·터치 포함)이 있었는지 */
function useArmed() {
  const [armed, setArmed] = useState(false)
  useEffect(() => {
    if (reduced() || window.scrollY > 4) {
      setArmed(true)
      return
    }
    const on = () => setArmed(true)
    const opts = { passive: true, once: true }
    window.addEventListener('scroll', on, opts)
    window.addEventListener('wheel', on, opts)
    window.addEventListener('touchmove', on, opts)
    return () => {
      window.removeEventListener('scroll', on)
      window.removeEventListener('wheel', on)
      window.removeEventListener('touchmove', on)
    }
  }, [])
  return armed
}

/* 요소가 화면 위쪽 70% 안에 들어왔는지 (한 번 들어오면 계속) */
function useReached(armed) {
  const ref = useRef(null)
  const [hit, setHit] = useState(false)
  useEffect(() => {
    const el = ref.current
    if (!el || !armed || hit) return
    const io = new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting) {
          setHit(true)
          io.disconnect()
        }
      },
      { rootMargin: '0px 0px -30% 0px' },
    )
    io.observe(el)
    return () => io.disconnect()
  }, [armed, hit])
  return [ref, hit]
}

/* ── 예온이 검게 지운 부분 ── */
function Redacted({ text }) {
  const [open, setOpen] = useState(false)
  const timer = useRef(0)
  useEffect(() => () => clearTimeout(timer.current), [])
  const click = () => {
    setOpen(true)
    clearTimeout(timer.current)
    timer.current = setTimeout(() => setOpen(false), REDACT_MS)
  }
  return (
    <button
      type="button"
      className={`rf-ix__redact${open ? ' is-open' : ''}`}
      onClick={click}
      aria-label={open ? text : '지워진 기록'}
    >
      <span className="rf-ix__redact-text" aria-hidden="true">{text}</span>
    </button>
  )
}

/* '{{…}}'를 지운 줄로 바꿔서 그림 */
function Text({ value }) {
  const parts = value.split(/\{\{(.+?)\}\}/)
  return parts.map((p, i) => (i % 2 ? <Redacted key={i} text={p} /> : p))
}

/* ── 여백 메모: 한 글자씩 ── */
function Margin({ notes, armed, extra, extraOn }) {
  const [ref, hit] = useReached(armed)
  let at = 0
  return (
    <aside ref={ref} className="rf-ix__margin" aria-label="여백 메모">
      {notes.map((n, i) => {
        const start = at
        at += [...n.t].length * CH_MS + NOTE_GAP_MS
        return <Note key={i} note={n} on={hit} start={start} />
      })}
      {/* 우산 이스터에그: 칸이 쓱 늘어나고 문장이 위에서 내려온 뒤 한 글자씩 */}
      {extra && (
        <div className={`rf-ix__more${extraOn ? ' is-on' : ''}`} aria-hidden={!extraOn}>
          <div className="rf-ix__more-in">
            <Note note={extra} on={extraOn} start={520} />
          </div>
        </div>
      )}
    </aside>
  )
}

function Note({ note, on, start }) {
  const chars = [...note.t]
  return (
    <p className={`rf-ix__note ${note.say ? 'is-say' : 'is-thought'}${on ? ' is-on' : ''}`}>
      <span className="rf-ix__sr">{note.t}</span>
      <span aria-hidden="true">
        {chars.map((c, i) => (
          <span key={i} className="rf-ix__ch" style={{ '--t': `${start + i * CH_MS}ms` }}>
            {c}
          </span>
        ))}
      </span>
    </p>
  )
}

/* ── 이스터에그 ── */
function Umbrella({ onOpen }) {
  const [tilt, setTilt] = useState(false)
  const click = () => {
    setTilt((t) => !t)
    onOpen()
  }
  return (
    <button type="button" className={`rf-ix__obj rf-ix__umbrella${tilt ? ' is-on' : ''}`} onClick={click} aria-label="Umbrella">
      <svg viewBox="0 0 32 30" aria-hidden="true">
        <path d="M2 14 C 3 6, 10 2, 16 2 C 22 2, 29 6, 30 14 C 27 12, 24 12, 21.5 14 C 19.5 12, 12.5 12, 10.5 14 C 8 12, 5 12, 2 14 Z" fill="currentColor" />
        <path d="M16 13 V 26 C 16 28.5, 12.5 28.5, 12.5 26" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
      </svg>
    </button>
  )
}

function Frog() {
  const [state, setState] = useState('sit') // sit | hop | back
  const timer = useRef(0)
  useEffect(() => () => clearTimeout(timer.current), [])
  const click = () => {
    if (state !== 'sit') return
    setState('hop')
    // 관찰 후 방생 → 한참 뒤 슬그머니 돌아옴
    timer.current = setTimeout(() => setState('back'), 9000)
  }
  return (
    <button
      type="button"
      className={`rf-ix__obj rf-ix__frog is-${state}`}
      onClick={click}
      onAnimationEnd={() => state === 'back' && setState('sit')}
      aria-label="Frog"
    >
      <svg viewBox="0 0 40 30" aria-hidden="true">
        <g fill="currentColor">
          <circle cx="13" cy="7" r="4.5" />
          <circle cx="27" cy="7" r="4.5" />
          <ellipse cx="20" cy="17" rx="13" ry="9" />
          <ellipse cx="7" cy="26" rx="6" ry="3" />
          <ellipse cx="33" cy="26" rx="6" ry="3" />
        </g>
      </svg>
    </button>
  )
}

/* 네잎클로버 — 누르면 '처리 보류'가 잠깐 '보관 중' */
function Clover({ line }) {
  const [kept, setKept] = useState(false)
  const timer = useRef(0)
  useEffect(() => () => clearTimeout(timer.current), [])
  const click = () => {
    setKept(true)
    clearTimeout(timer.current)
    timer.current = setTimeout(() => setKept(false), 2600)
  }
  return (
    <>
      {line.text}
      <span className={`rf-ix__swap${kept ? ' is-alt' : ''}`}>
        <span className="rf-ix__swap-a">{line.tail}</span>
        <span className="rf-ix__swap-b" aria-hidden={!kept}>{line.alt}</span>
      </span>
      <button type="button" className="rf-ix__clover" onClick={click} aria-label="Four-leaf clover">
        <svg viewBox="0 0 20 20" aria-hidden="true">
          <g fill="currentColor">
            <circle cx="7" cy="7" r="3.6" />
            <circle cx="13" cy="7" r="3.6" />
            <circle cx="7" cy="13" r="3.6" />
            <circle cx="13" cy="13" r="3.6" />
          </g>
          <path d="M10 10 L 14.5 18.5" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
        </svg>
      </button>
    </>
  )
}

/* 분류 칸 — 누르면 '측정 오차'를 적었다가 줄을 긋고 다시 비움 */
const GUESS = '측정 오차'
function Classify() {
  const [text, setText] = useState('')
  const [phase, setPhase] = useState('blank') // blank | typing | struck | fading
  const timers = useRef([])
  useEffect(() => () => timers.current.forEach(clearTimeout), [])
  const click = () => {
    if (phase !== 'blank') return
    const at = (ms, fn) => timers.current.push(setTimeout(fn, ms))
    setPhase('typing')
    ;[...GUESS].forEach((_, i) => at(140 + i * 120, () => setText(GUESS.slice(0, i + 1))))
    const done = 140 + GUESS.length * 120
    at(done + 700, () => setPhase('struck'))
    at(done + 2100, () => setPhase('fading'))
    at(done + 2800, () => {
      setText('')
      setPhase('blank')
    })
  }
  return (
    <button type="button" className={`rf-ix__class is-${phase}`} onClick={click} aria-label="Classification: blank">
      {phase === 'blank' ? '——' : <span className="rf-ix__guess">{text}</span>}
    </button>
  )
}

/* 본문 한 줄 */
function Line({ line }) {
  if (typeof line === 'string') return <Text value={line} />
  if (line.clover) return <Clover line={line} />
  if (line.classify)
    return (
      <span className="rf-ix__classline">
        {line.text} <Classify />
      </span>
    )
  return null
}

/* ── 항목 하나 ── */
function Entry({ entry, armed }) {
  const [extraOn, setExtraOn] = useState(false)
  const { kind } = entry

  const body =
    kind === 'gap' ? (
      <div className={`rf-ix__gap${entry.size === 'long' ? ' is-long' : ''}`}>
        <span className="rf-ix__gap-label rf-mono">{entry.label}</span>
        {entry.sub && <p className="rf-ix__gap-sub">{entry.sub}</p>}
      </div>
    ) : kind === 'incident' ? (
      <div className="rf-ix__incident">
        <header className="rf-ix__inc-head">
          <span className="rf-ix__inc-no rf-mono">사건 {entry.no}</span>
          <h2 className="rf-ix__inc-title">{entry.title}</h2>
          {entry.egg === 'umbrella' && <Umbrella onOpen={() => setExtraOn(true)} />}
        </header>
        <dl className="rf-ix__rows">
          {entry.rows.map(([k, v]) => (
            <div key={k} className="rf-ix__row">
              <dt>{k}</dt>
              <dd>
                <Text value={v} />
              </dd>
            </div>
          ))}
        </dl>
      </div>
    ) : (
      <ul className="rf-ix__lines">
        {entry.lines.map((l, i) => (
          <li key={i}>
            <Line line={l} />
          </li>
        ))}
      </ul>
    )

  return (
    <article className={`rf-ix__entry rf-ix__entry--${kind}`}>
      <div className="rf-ix__date rf-mono">
        <time>{entry.date}</time>
        {entry.sub && kind !== 'gap' && <span className="rf-ix__day">{entry.sub}</span>}
        {entry.egg === 'frog' && <Frog />}
      </div>
      <div className="rf-ix__body">{body}</div>
      {entry.margin && <Margin notes={entry.margin} armed={armed} extra={entry.eggMargin} extraOn={extraOn} />}
    </article>
  )
}

export default function Interaction() {
  const armed = useArmed()
  return (
    <main className="rf-ix">
      <div className="rf-ix__top">
        <span className="rf-label">(03) Timeline</span>
        <span className="rf-label">RF-01 / 2013 — DAY 001</span>
      </div>
      <h1 className="rf-display rf-ix__h1">Interaction</h1>

      <div className="rf-ix__sheet">
        <dl className="rf-ix__doc">
          {DOC.map(([k, v]) => (
            <div key={k}>
              <dt>{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
          <div className="rf-ix__doc-margin">
            <dt>여백 메모</dt>
            <dd>
              <span className="rf-ix__mark">작성자 불명</span>
            </dd>
          </div>
        </dl>

        <div className="rf-ix__log">
          {ENTRIES.map((e, i) => (
            <Entry key={i} entry={e} armed={armed} />
          ))}
        </div>
      </div>
    </main>
  )
}
