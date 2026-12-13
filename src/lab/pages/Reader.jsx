/* ==========================================================
   RF-01 / 긴 글 읽기 화면 (Reader)
   원래 Chronicles 읽기 화면 → STEP 7-E에서 Chronicles를 Research logs로 합치면서
   글 로그(LogNote) 전용으로 떼어 냄. 글꼴·크기 · 진행선 · 읽은 위치 기억
   ========================================================== */
import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { TLink } from '../Layout.jsx'
import { fmtDateTime, pad2 } from '../data/api.js'
import { sanitizeHtml, htmlText } from '../data/html.js'
import {
  toBlocks,
  textStats,
  SIZES,
  loadPrefs,
  savePrefs,
  getProgress,
  setProgress,
} from '../data/reading.js'
import './chronicles.css'

const SUBJECT_LABEL = { yeon: 'S-01 서예온', evie: 'S-02 이비' }

/* 화면 가운데 기준으로 본문을 얼마나 읽었는지 (0~1) */
function readRatio(el) {
  const r = el.getBoundingClientRect()
  if (!r.height) return 0
  return Math.min(1, Math.max(0, (window.innerHeight * 0.5 - r.top) / r.height))
}

function scrollToRatio(el, p, behavior = 'auto') {
  const r = el.getBoundingClientRect()
  const top = r.top + window.scrollY + p * r.height - window.innerHeight * 0.5
  window.scrollTo({ top: Math.max(0, top), behavior })
}

/* ── 읽기 화면 ──
   html=true면 본문을 안전하게 거른 HTML로 보여줌
   progressKey: 읽은 위치 저장 이름 (글 로그는 'n12'처럼 따로) */
export function Reader({
  post,
  owner,
  unlocked,
  code: codeProp,
  html = false,
  progressKey,
  editTo,
  spec = [],
  access,
}) {
  const pkey = progressKey ?? post.id
  const [prefs, setPrefs] = useState(loadPrefs)
  const [pct, setPct] = useState(0)
  const [resume, setResume] = useState(() => {
    const p = getProgress(pkey)
    return p != null && p > 0.03 && p < 0.97 ? p : null
  })

  const textRef = useRef(null)
  const barRef = useRef(null)

  const blocks = useMemo(() => (html ? [] : toBlocks(post.body)), [post.body, html])
  const safe = useMemo(() => (html ? sanitizeHtml(post.body) : ''), [post.body, html])
  const stats = textStats(html ? htmlText(safe) : post.body)
  const code = codeProp ?? '—'
  const classified = post.access === 'classified'
  const subjects = (post.subjects ?? []).map((s) => SUBJECT_LABEL[s] ?? s)

  useEffect(() => savePrefs(prefs), [prefs])

  /* 스크롤 → 진행선 + 퍼센트 + 읽은 위치 저장 */
  useEffect(() => {
    let raf = 0
    let last = -1
    let saveTimer = 0

    const measure = (save) => {
      raf = 0
      const el = textRef.current
      if (!el) return
      const p = readRatio(el)
      barRef.current?.style.setProperty('--p', p.toFixed(4))
      const n = Math.round(p * 100)
      if (n !== last) {
        last = n
        setPct(n)
      }
      // 맨 위(0%)는 저장 안 함: 페이지를 열자마자 이전 기록이 지워지지 않게
      if (save && p >= 0.02) {
        clearTimeout(saveTimer)
        saveTimer = setTimeout(() => setProgress(pkey, p >= 0.98 ? 1 : p), 400)
      }
    }

    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(() => measure(true))
    }
    const onResize = () => {
      if (!raf) raf = requestAnimationFrame(() => measure(false))
    }

    measure(false)
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', onResize)
    return () => {
      cancelAnimationFrame(raf)
      clearTimeout(saveTimer)
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', onResize)
    }
  }, [pkey, prefs.face, prefs.size])

  /* 글꼴·크기를 바꿔도 읽던 문장을 화면 가운데에 유지 */
  const adjust = (next) => {
    const el = textRef.current
    const p = el ? readRatio(el) : 0
    setPrefs((cur) => ({ ...cur, ...next }))
    if (p > 0 && p < 1) {
      requestAnimationFrame(() =>
        requestAnimationFrame(() => textRef.current && scrollToRatio(textRef.current, p)),
      )
    }
  }

  const onResume = () => {
    if (textRef.current && resume != null) scrollToRatio(textRef.current, resume, 'smooth')
    setResume(null)
  }

  return (
    <>
      {/* 맨 위 진행선: body에 바로 그림 (페이지 틀 .rf-page 밖) */}
      {createPortal(
        <div className="rf-read__progress" ref={barRef} aria-hidden="true">
          <i />
        </div>,
        document.body,
      )}

      <div className="rf-read__grid">
        {/* ── 왼쪽: 읽기 설정 + 기록표 ── */}
        <aside className="rf-read__side">
          <p className="rf-label">(Reader)</p>

          <div className="rf-read__ctrls">
            <div className="rf-read__ctrl">
              <span className="rf-label">Face</span>
              <div className="rf-read__seg" role="radiogroup" aria-label="Typeface">
                {[
                  ['serif', '명조 Serif'],
                  ['sans', '고딕 Sans'],
                ].map(([f, label]) => (
                  <button
                    key={f}
                    type="button"
                    role="radio"
                    aria-checked={prefs.face === f}
                    className={`rf-read__opt${prefs.face === f ? ' is-on' : ''}`}
                    onClick={() => prefs.face !== f && adjust({ face: f })}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="rf-read__ctrl">
              <span className="rf-label">Size</span>
              <div className="rf-read__size">
                <button
                  type="button"
                  className="rf-read__step"
                  onClick={() => adjust({ size: prefs.size - 1 })}
                  disabled={prefs.size === 0}
                  aria-label="Smaller text"
                >
                  A−
                </button>
                <span className="rf-label rf-mono rf-read__px">{SIZES[prefs.size]}px</span>
                <button
                  type="button"
                  className="rf-read__step"
                  onClick={() => adjust({ size: prefs.size + 1 })}
                  disabled={prefs.size === SIZES.length - 1}
                  aria-label="Larger text"
                >
                  A+
                </button>
              </div>
            </div>

            <div className="rf-read__ctrl">
              <span className="rf-label">Progress</span>
              <span className="rf-label rf-mono rf-read__pct">
                {String(pct).padStart(3, '0')}%
              </span>
            </div>
          </div>

          {resume != null && (
            <button type="button" className="rf-label rf-read__resume" onClick={onResume}>
              Resume at {pad2(Math.round(resume * 100))}% ↓
            </button>
          )}

          <ul className="rf-spec rf-read__spec">
            {spec.map(([k, v]) => (
              <li key={k}>
                <span className="rf-label">{k}</span>
                <span className="rf-spec__value rf-mono">{v}</span>
              </li>
            ))}
            <li>
              <span className="rf-label">Code</span>
              <span className="rf-spec__value rf-mono">{code}</span>
            </li>
            <li>
              <span className="rf-label">Subjects</span>
              <span className="rf-spec__value rf-mono">
                {subjects.length ? subjects.join(' · ') : '—'}
              </span>
            </li>
            <li>
              <span className="rf-label">Length</span>
              <span className="rf-spec__value rf-mono">
                {stats.chars.toLocaleString()} · ≈ {pad2(stats.minutes)} min
              </span>
            </li>
            <li>
              <span className="rf-label">Logged</span>
              <span className="rf-spec__value rf-mono">{fmtDateTime(post.created_at)}</span>
            </li>
            <li>
              <span className="rf-label">Revised</span>
              <span className="rf-spec__value rf-mono">{fmtDateTime(post.updated_at)}</span>
            </li>
            <li>
              <span className="rf-label">Access</span>
              <span className="rf-spec__value rf-mono">{access ?? post.access}</span>
            </li>
          </ul>

          {owner === true && editTo && (
            <TLink
              to={editTo}
              className="rf-label rf-read__edit"
            >
              Edit record →
            </TLink>
          )}
        </aside>

        {/* ── 오른쪽: 본문 ── */}
        <article className="rf-read__article">
          {classified && (
            <span className="rf-read__flag">
              Classified · {unlocked ? 'clearance granted' : 'owner view'}
            </span>
          )}
          <h1 className="rf-read__title">{post.title || '(Untitled)'}</h1>
          <p className="rf-label rf-mono rf-read__byline">
            {code} · ≈ {pad2(stats.minutes)} min read
          </p>

          <div
            ref={textRef}
            className={`rf-read__text is-${prefs.face}`}
            style={{ '--rf-size': `${SIZES[prefs.size]}px` }}
          >
            {html ? (
              safe ? (
                <div className="rf-html rf-read__html" dangerouslySetInnerHTML={{ __html: safe }} />
              ) : (
                <p className="rf-read__empty">—</p>
              )
            ) : blocks.length ? (
              blocks.map((b, k) =>
                b.type === 'break' ? (
                  <hr key={k} className="rf-read__break" />
                ) : (
                  <p key={k}>{b.text}</p>
                ),
              )
            ) : (
              <p className="rf-read__empty">—</p>
            )}
          </div>

          <div className="rf-read__end">
            <span className="rf-label">— End of record —</span>
            <span className="rf-label rf-mono">{code}</span>
          </div>
        </article>
      </div>
    </>
  )
}
