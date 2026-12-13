import { Fragment, useEffect, useMemo, useRef, useState } from 'react'
import { SUBJECTS, parseInline, redactionStats } from '../data/subjects.js'
import { fetchSubjectPhoto, unlockRedactions, savedCode, imageUrl, pad2 } from '../data/api.js'
import { useAuth } from '../data/auth.js'
import './admin.css'          // 입력칸·버튼 스타일 재사용
import './subject.css'
import Lens from '../components/Lens.jsx'
import { readStatus } from '../data/status.js'

/* 검은 줄 안을 채우는 투명 글자: 실제 한글처럼 폭을 차지하고 줄바꿈됨 */
const FILL = '가'

/* ── 조절 손잡이: 06 마지막 흐린 줄 ──
   FAINT_AT: 줄이 이만큼(0~1) 화면에 들어오면 떠오르기 시작
   떠오르는 시간·대기 시간·진하기는 subject.css 맨 위 --faint-* */
const FAINT_AT = 0.4

function Bar({ n, label = 'Redacted', restricted = false }) {
  return (
    <span
      className={`rf-redact${restricted ? ' rf-redact--restricted' : ''}`}
      role="img"
      aria-label={label}
    >
      {FILL.repeat(Math.max(1, n))}
    </span>
  )
}

/* 값이 검은 줄로만 이루어져 있는지 */
const onlyBars = (v) => /^(\s*\[\[\d+\]\]\s*)+$/.test(v ?? '')

function Inline({ v }) {
  return parseInline(v).map((s, i) => {
    if (s.t === 'bar') return <Bar key={i} n={s.n} />
    if (s.t === 'del') return <del key={i}>{s.v}</del>
    return <Fragment key={i}>{s.v}</Fragment>
  })
}

/* 값 칸: 렌즈 문장이 있으면 겉 문장과 같은 자리에 겹쳐 둠 (2-5-B에서 렌즈로 드러남) */
function Value({ line }) {
  if (!line.lens) {
    return (
      <span className="rf-sub__v">
        <Inline v={line.v} />
      </span>
    )
  }
  return (
    <span className="rf-sub__v">
      <span className="rf-sub__layers">
        <span className="rf-sub__face">
          <Inline v={line.v} />
        </span>
        <span className="rf-sub__under" aria-hidden="true">
          {line.lens}
        </span>
      </span>
    </span>
  )
}

/* 06 마지막 줄: 화면에 완전히 들어온 뒤에야 흐리게 떠오름 */
function FaintLine({ line }) {
  const ref = useRef(null)
  const [seen, setSeen] = useState(false)

  useEffect(() => {
    const el = ref.current
    if (!el || seen) return
    const io = new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting) {
          setSeen(true)
          io.disconnect()
        }
      },
      { threshold: FAINT_AT },
    )
    io.observe(el)
    return () => io.disconnect()
  }, [seen])

  return (
    <div ref={ref} className={`rf-sub__line is-faint${seen ? ' is-seen' : ''}`}>
      <span className="rf-sub__k">{line.k}</span>
      <Value line={line} />
    </div>
  )
}

/* 열리는 줄 */
function LockLine({ line, no, text, animate, firstRef }) {
  if (text == null) {
    return (
      <div ref={no === 1 ? firstRef : undefined} className="rf-sub__line rf-sub__line--lock">
        <span className="rf-sub__k rf-sub__rtag">R-{pad2(no)}</span>
        <span className="rf-sub__v">
          <Bar n={line.len} restricted label={`Restricted line R-${pad2(no)}`} />
        </span>
      </div>
    )
  }
  return (
    <div
      ref={no === 1 ? firstRef : undefined}
      className={`rf-sub__line rf-sub__line--lock is-open${animate ? ' is-anim' : ''}`}
      style={{ '--d': no - 1 }}
    >
      <span className="rf-sub__k rf-sub__rtag">R-{pad2(no)} · Declassified</span>
      <span className="rf-sub__v rf-sub__opentext">
        {text}
        {animate && <i className="rf-sub__lid" aria-hidden="true" />}
      </span>
    </div>
  )
}

function Line({ line }) {
  if (line.faint) return <FaintLine line={line} />
  const sealedRow = !line.k && onlyBars(line.v)   // 라벨 없는 가린 줄 → SEALED 표시
  const full = !line.k && !sealedRow              // 라벨 없는 일반 문장 → 한 줄 전체
  const cls = ['rf-sub__line', full ? 'rf-sub__line--nok' : '', line.lens ? 'has-lens' : '']
    .filter(Boolean)
    .join(' ')
  return (
    <div className={cls}>
      {line.k && <span className="rf-sub__k">{line.k}</span>}
      {sealedRow && <span className="rf-sub__k rf-sub__stag">Sealed</span>}
      <Value line={line} />
      {line.lens && (
        <span className="rf-sub__mark" aria-hidden="true">
          ◌
        </span>
      )}
    </div>
  )
}

function Corners() {
  return (
    <>
      <span className="rf-sub__c rf-sub__c--tl" aria-hidden="true" />
      <span className="rf-sub__c rf-sub__c--tr" aria-hidden="true" />
      <span className="rf-sub__c rf-sub__c--bl" aria-hidden="true" />
      <span className="rf-sub__c rf-sub__c--br" aria-hidden="true" />
    </>
  )
}

/* ── 열람 칸 ── */
function AccessPanel({ count, mode, onUnlock }) {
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
      return
    }
    setStatus('idle')
  }

  return (
    <section id="rf-sub-access" className="rf-sub__access" aria-label="Restricted lines">
      <p className="rf-sub__accesshead">열람 제한 {count}줄</p>

      {mode === 'owner' && (
        <p className="rf-sub__accesstext">
          작성자 화면 — 열람 제한 줄이 모두 보임. 봉인된 줄은 원문이 없음.
        </p>
      )}

      {mode === 'granted' && (
        <p className="rf-sub__accesstext">
          열람 허가됨 — {count}줄이 열림. 봉인된 줄은 그대로 봉인됨.
        </p>
      )}

      {(mode === 'sealed' || mode === 'checking') && (
        <form onSubmit={submit} noValidate>
          <p className="rf-sub__accesstext">
            열람 제한 상태. 제한 해제를 위해 열람 코드를 입력할 것.
          </p>
          <label className="rf-field">
            <span className="rf-label rf-field__label">(열람 코드)</span>
            <input
              className="rf-field__input"
              type="password"
              name="access-code"
              autoComplete="off"
              spellCheck="false"
              value={code}
              onChange={(e) => {
                setCode(e.target.value)
                if (status === 'error') setStatus('idle')
              }}
              placeholder="••••••••"
            />
          </label>
          <button
            type="submit"
            className={`rf-btn${busy ? ' is-busy' : ''}`}
            disabled={busy || !code.trim()}
          >
            <span>{busy ? '확인 중…' : '열람'}</span>
            <span aria-hidden="true">→</span>
            <i className="rf-btn__progress" aria-hidden="true" />
          </button>
          <p
            className={`rf-label rf-admin__msg${status === 'error' ? ' is-alert' : ''}`}
            role="status"
            aria-live="polite"
          >
            {status === 'error'
              ? `열람 거부 — 코드 불일치 · 시도 ${pad2(attempts)}회`
              : '모든 열람 시도는 기록됨.'}
          </p>
        </form>
      )}
    </section>
  )
}

export default function SubjectProfile({ id }) {
  const s = SUBJECTS[id]
  const stats = useMemo(() => redactionStats(s), [s])
  const status = readStatus(id)
  const { loading, user, owner } = useAuth()
  const userId = user?.id ?? null
  const [map, setMap] = useState(null)          // 열린 줄 { 키: 문장 }
  const [mode, setMode] = useState('checking')  // checking | sealed | granted | owner
  const [animate, setAnimate] = useState(false)
  const [photo, setPhoto] = useState(undefined) // undefined = 확인 중, null = 없음
  const [photoLoaded, setPhotoLoaded] = useState(false)
  const firstLockRef = useRef(null)
  const sectionRefs = useRef({})
  const mainRef = useRef(null)
  const [found, setFound] = useState(0)   // 렌즈로 찾은 개수

  /* 열리는 줄 번호 (R-01 ~) */
  const lockNo = useMemo(() => {
    const m = {}
    let n = 0
    for (const sec of s.sections) for (const l of sec.lines) if (l.lock) m[l.lock] = ++n
    return m
  }, [s])

  /* 사진 */
  useEffect(() => {
    let alive = true
    setPhoto(undefined)
    setPhotoLoaded(false)
    fetchSubjectPhoto(id)
      .then((r) => {
        if (alive) setPhoto(r?.path ?? null)
      })
      .catch((err) => {
        console.warn('[RF-01] subject photo unavailable:', err)
        if (alive) setPhoto(null)
      })
    return () => {
      alive = false
    }
  }, [id])

  /* 열리는 줄: 주인이면 코드 없이, 이 탭에서 코드를 맞힌 적 있으면 자동으로 */
  useEffect(() => {
    if (loading) return
    if (userId && owner === null) return   // 주인 확인 중
    let alive = true
    setAnimate(false)
    ;(async () => {
      if (owner === true) {
        const r = await unlockRedactions(null)
        if (!alive) return
        if (r.ok) {
          setMap(r.map)
          setMode('owner')
          return
        }
      }
      const code = savedCode()
      if (code) {
        const r = await unlockRedactions(code)
        if (!alive) return
        if (r.ok) {
          setMap(r.map)
          setMode('granted')
          return
        }
      }
      if (alive) {
        setMap(null)
        setMode('sealed')
      }
    })()
    return () => {
      alive = false
    }
  }, [id, loading, userId, owner])

  const onUnlock = async (code) => {
    const r = await unlockRedactions(code)
    if (!r.ok) return false
    firstLockRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    setAnimate(true)
    setMap(r.map)
    setMode('granted')
    return true
  }

  const jump = (no) =>
    sectionRefs.current[no]?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  const toAccess = () =>
    document.getElementById('rf-sub-access')?.scrollIntoView({ behavior: 'smooth', block: 'center' })

  const clearance = { checking: '확인 중…', sealed: '없음', granted: '허가됨', owner: '작성자' }[mode]

  /* 문서 상태: 0인 항목은 생략 */
  const docState = [
    stats.struck ? `정정 ${stats.struck}` : null,
    stats.sealed ? `봉인 ${stats.sealed}` : null,
    stats.locks ? `열람 제한 ${stats.locks}` : null,
  ].filter(Boolean)

  return (
    <main className="rf-sub">
      <div className="rf-sub__top">
        <span className="rf-label">
          ({s.no}) {s.observed === s.recorder ? 'Profile' : 'Observation'}
        </span>
        <span className="rf-label">RF-01 / Subject file</span>
      </div>
      <h1 className="rf-display rf-sub__title">Subject {s.no}</h1>

      {/* ── 노션식 문서 한 장 ── */}
      <article ref={mainRef} className="rf-sub__sheet">
        <header className="rf-sub__head">
          <figure className="rf-sub__photo">
            <div
              className={`rf-sub__plate${photo ? '' : ' is-empty'}${photoLoaded ? ' is-loaded' : ''}`}
            >
              {photo && (
                <img
                  ref={(el) => {
                    if (el && el.complete && el.naturalWidth) setPhotoLoaded(true)
                  }}
                  src={imageUrl(photo)}
                  alt={`${s.code} ${s.name}`}
                  decoding="async"
                  draggable="false"
                  onLoad={() => setPhotoLoaded(true)}
                  onError={() => setPhotoLoaded(true)}
                />
              )}
              {photo === null && <span className="rf-sub__nophoto">사진 없음</span>}
              <Corners />
            </div>
            <figcaption className="rf-sub__cap rf-mono">Fig. {s.no}</figcaption>
          </figure>

          <div className="rf-sub__who">
            <p className="rf-sub__kind rf-mono">
              {s.code} · {s.kindKo}
            </p>
            <p className="rf-sub__name">{s.name}</p>
            <p className="rf-sub__alt">
              {s.hanja && <span>{s.hanja}</span>}
              <span>{s.latin}</span>
            </p>
          </div>
        </header>

        {/* 속성표 */}
        <dl className="rf-sub__props">
          <div>
            <dt>상태</dt>
            <dd>
              <span className={`rf-sub__chip rf-sub__chip--${id}`}>{status.label}</span>
              <span className="rf-sub__chipnote">{status.note}</span>
            </dd>
          </div>
          <div>
            <dt>기록자</dt>
            <dd>
              {s.recorder} 서예온{s.recorder === s.observed ? ' (본인)' : ''}
            </dd>
          </div>
          {docState.length > 0 && (
            <div>
              <dt>문서 상태</dt>
              <dd>{docState.join(' · ')}</dd>
            </div>
          )}
          {stats.lenses > 0 && (
            <div>
              <dt>겹친 문장</dt>
              <dd>
                <span className="rf-mono">
                  {found} / {stats.lenses}
                </span>{' '}
                찾음
              </dd>
            </div>
          )}
          {stats.locks > 0 && (
            <div>
              <dt>열람 권한</dt>
              <dd>
                {clearance}
                {mode === 'sealed' && (
                  <button type="button" className="rf-sub__req" onClick={toAccess}>
                    코드 입력 ↓
                  </button>
                )}
              </dd>
            </div>
          )}
        </dl>

        {stats.lenses > 0 && (
          <p className="rf-sub__callout rf-sub__hint">
            <span>
              <i className="rf-sub__ring" aria-hidden="true" /> 표시가 있는 줄은
              렌즈로 다시 볼 수 있음 —{' '}
              <span className="rf-sub__hint-pc">마우스를 올려 보세요.</span>
              <span className="rf-sub__hint-touch">길게 눌러 보세요.</span>
            </span>
          </p>
        )}

        {/* 목차 */}
        <nav className="rf-sub__toc" aria-label="목차">
          {s.sections.map((sec) => (
            <button key={sec.no} type="button" onClick={() => jump(sec.no)}>
              <span className="rf-mono">{sec.no}</span>
              {sec.title}
            </button>
          ))}
        </nav>

        {/* 섹션 */}
        {s.sections.map((sec) => (
          <section
            key={sec.no}
            ref={(el) => (sectionRefs.current[sec.no] = el)}
            className="rf-sub__sec"
            aria-labelledby={`sub-${id}-${sec.no}`}
          >
            <h2 id={`sub-${id}-${sec.no}`} className="rf-sub__sechead">
              <span className="rf-mono">{sec.no}</span>
              {sec.title}
            </h2>

            <div className="rf-sub__lines">
              {sec.lines.map((line, i) =>
                line.lock ? (
                  <LockLine
                    key={line.lock}
                    line={line}
                    no={lockNo[line.lock]}
                    text={map?.[line.lock]}
                    animate={animate}
                    firstRef={firstLockRef}
                  />
                ) : (
                  <Line key={i} line={line} />
                ),
              )}
            </div>
          </section>
        ))}

        <footer className="rf-sub__sign">
          {s.signature.map((t) => (
            <p key={t}>{t}</p>
          ))}
        </footer>

        {stats.locks > 0 && <AccessPanel count={stats.locks} mode={mode} onUnlock={onUnlock} />}
      </article>
      {stats.lenses > 0 && <Lens rootRef={mainRef} id={id} onFound={setFound} />}
    </main>
  )
}
