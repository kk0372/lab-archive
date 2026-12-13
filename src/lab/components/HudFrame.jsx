import { useEffect, useRef } from 'react'
import './hud.css'
import { dayNumber } from '../data/api.js'

/* ──────────────────────────────────────────────
   조절용 값
   ────────────────────────────────────────────── */
const CONFIG = {
  roomTemp: '23.0',
  anomalyTemp: '23.1',              // 아주 가끔 튀는 값
  nightTemp: '21.4',                // 새벽 관찰 때 (이스터에그 G)
  nightAnomalyTemp: '21.5',
  nightHours: [3, 5],               // 보는 사람 시간으로 3:00 ~ 4:59
  anomalyEveryMs: [20000, 45000],   // 몇 초에 한 번 튈지 (최소, 최대)
  anomalyHoldMs: 700,               // 튄 상태로 유지되는 시간
  obsStart: 147,                    // 첫 방문 때 148번부터 시작
}

const pad4 = (n) => String(Math.max(0, Math.round(n))).padStart(4, '0')

/* 관찰 번호: 새 탭(세션)마다 +1, 새로고침으로는 안 올라감.
   컴포넌트 밖에서 한 번만 계산하니까 개발 모드에서 두 번 올라가지 않음. */
function getObservationNo() {
  try {
    const cached = sessionStorage.getItem('rf-obs-session')
    if (cached) return Number(cached)
    const next = (Number(localStorage.getItem('rf-obs-count')) || CONFIG.obsStart) + 1
    localStorage.setItem('rf-obs-count', String(next))
    sessionStorage.setItem('rf-obs-session', String(next))
    return next
  } catch {
    return CONFIG.obsStart + 1
  }
}

const OBS_NO = String(getObservationNo()).padStart(4, '0')

/* 이스터에그 D: 개발자 도구 콘솔을 연 사람에게 (페이지를 열 때 한 번) */
/* 색을 넣지 않음: 콘솔 테마(밝은/어두운)에 따라 안 보일 수 있어서 */
console.log(`RF-01 / unauthorized observation detected\n관찰자 기록됨 (OBS. ${OBS_NO})`)

/* 녹화 시작 시각: 관찰 번호처럼 탭(세션)마다 새로 시작, 새로고침으로는 안 바뀜 */
function getRecStart() {
  try {
    const cached = Number(sessionStorage.getItem('rf-rec-start'))
    if (cached) return cached
    const now = Date.now()
    sessionStorage.setItem('rf-rec-start', String(now))
    return now
  } catch {
    return Date.now()
  }
}
const REC_START = getRecStart()

const pad2 = (n) => String(n).padStart(2, '0')
const recTime = () => {
  const s = Math.floor((Date.now() - REC_START) / 1000)
  return `${pad2(Math.floor(s / 3600))}:${pad2(Math.floor(s / 60) % 60)}:${pad2(s % 60)}`
}
/* 이스터에그 G: 새벽 관찰. ?lab&egg=night → 항상 (테스트용) */
const forceNight = /[?&]egg=night\b/.test(window.location.search)
const isNight = () => {
  const h = new Date().getHours()
  return forceNight || (h >= CONFIG.nightHours[0] && h < CONFIG.nightHours[1])
}

const dayNow = () => {
  const n = dayNumber(new Date().toISOString())
  return n == null ? '???' : String(n).padStart(3, '0')
}

/* shell: 관찰 화면 + 유리 패널 구성일 때 (지금은 메인만, STEP 5부터 전체) */
export default function HudFrame({ shell = false }) {
  const xRef = useRef(null)
  const yRef = useRef(null)
  const clockRef = useRef(null)
  const tempRef = useRef(null)
  const markXRef = useRef(null)
  const markYRef = useRef(null)
  const recRef = useRef(null)
  const dayRef = useRef(null)
  const nightRef = useRef(null)

  useEffect(() => {
    /* ── 커서 좌표 + 눈금자 표시선 ── */
    let px = 0
    let py = 0
    let pending = false
    let raf = 0

    const render = () => {
      pending = false
      if (xRef.current) xRef.current.textContent = pad4(px)
      if (yRef.current) yRef.current.textContent = pad4(py)
      if (markXRef.current) markXRef.current.style.transform = `translate3d(${px}px, 0, 0)`
      if (markYRef.current) markYRef.current.style.transform = `translate3d(0, ${py}px, 0)`
    }

    const onMove = (e) => {
      px = e.clientX
      py = e.clientY
      if (!pending) {
        pending = true
        raf = requestAnimationFrame(render)
      }
    }

    window.addEventListener('pointermove', onMove, { passive: true })
    window.addEventListener('pointerdown', onMove, { passive: true })

    /* ── 실시간 시계 ── */
    const fmt = new Intl.DateTimeFormat('en-GB', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    })
    let night = null
    const tickClock = () => {
      // 새벽 관찰: REC 옆 (Night shift) + 방 온도가 조금 낮음
      const n = isNight()
      if (n !== night) {
        night = n
        if (nightRef.current) nightRef.current.hidden = !n
        const el = tempRef.current
        if (el && !el.classList.contains('is-anomaly')) el.textContent = n ? CONFIG.nightTemp : CONFIG.roomTemp
      }
      if (clockRef.current) clockRef.current.textContent = fmt.format(new Date())
      if (recRef.current) recRef.current.textContent = recTime()
      if (dayRef.current) dayRef.current.textContent = dayNow()
    }
    tickClock()
    const clockId = setInterval(tickClock, 1000)

    /* ── 실내 온도 이상값 (아주 가끔) ── */
    let anomalyId = 0
    const schedule = () => {
      const [min, max] = CONFIG.anomalyEveryMs
      anomalyId = setTimeout(() => {
        const el = tempRef.current
        if (!el) return
        el.textContent = night ? CONFIG.nightAnomalyTemp : CONFIG.anomalyTemp
        el.classList.add('is-anomaly')
        anomalyId = setTimeout(() => {
          el.textContent = night ? CONFIG.nightTemp : CONFIG.roomTemp
          el.classList.remove('is-anomaly')
          schedule()
        }, CONFIG.anomalyHoldMs)
      }, min + Math.random() * (max - min))
    }
    schedule()

    return () => {
      cancelAnimationFrame(raf)
      clearInterval(clockId)
      clearTimeout(anomalyId)
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerdown', onMove)
    }
  }, [shell])

  return (
    <div className="rf-hud" aria-hidden="true">
      {/* 프레임 + 모서리 */}
      <div className="rf-hud__frame" />
      <span className="rf-hud__corner rf-hud__corner--tl" />
      <span className="rf-hud__corner rf-hud__corner--tr" />
      <span className="rf-hud__corner rf-hud__corner--bl" />
      <span className="rf-hud__corner rf-hud__corner--br" />

      {/* 눈금자 + 커서 표시선 */}
      <div className="rf-hud__ruler rf-hud__ruler--x" />
      <div className="rf-hud__ruler rf-hud__ruler--y" />
      <span ref={markXRef} className="rf-hud__marker rf-hud__marker--x" />
      <span ref={markYRef} className="rf-hud__marker rf-hud__marker--y" />

      {/* 상태값 */}
      {shell ? (
        <>
          {/* 관찰 화면 위: 녹화 표시 */}
          <div className="rf-hud__readout rf-hud__readout--tr">
            <span>
              <i className="rf-hud__rec" /> Rec <b ref={recRef}>{recTime()}</b>
              <span ref={nightRef} className="rf-hud__night" hidden>
                {' '}(Night shift)
              </span>
            </span>
            {/* 이스터에그 C: 메인에서 frog를 치면 잠깐 (ObsShell이 html.rf-egg-frog를 붙임) */}
            <span className="rf-hud__egg">Unmodelled input — ignored</span>
          </div>

          {/* 왼쪽 아래: 배율 + 축척 막대 */}
          <div className="rf-hud__readout rf-hud__readout--bl">
            <span className="rf-hud__scale">
              <i /> 200 <span className="rf-hud__unit">µm</span>
            </span>
            <span>
              Obj. <b>×40</b> / NA 0.65
            </span>
          </div>

          <div className="rf-hud__readout rf-hud__readout--bc">
            <span>
              Day <b ref={dayRef}>{dayNow()}</b>
            </span>
            <span>
              Room temp <b ref={tempRef}>{CONFIG.roomTemp}</b>°C
            </span>
          </div>
        </>
      ) : (
        <>
          <div className="rf-hud__readout rf-hud__readout--bl">
            <span>
              OBS. <b>{OBS_NO}</b>
            </span>
            <span>
              Subject status — <b>Stable</b>
            </span>
          </div>

          <div className="rf-hud__readout rf-hud__readout--bc">
            <span>
              Room temp <b ref={tempRef}>{CONFIG.roomTemp}</b>°C
            </span>
          </div>
        </>
      )}

      <div className="rf-hud__readout rf-hud__readout--br">
        <span>
          X <b ref={xRef}>----</b>&nbsp;&nbsp;Y <b ref={yRef}>----</b>
        </span>
        <span>
          Local <b ref={clockRef}>--:--:--</b>
        </span>
      </div>
    </div>
  )
}