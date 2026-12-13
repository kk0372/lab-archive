import { useCallback, useEffect, useRef, useState } from 'react'
import ObsPanel from './ObsPanel.jsx'
import DishLiquid from './DishLiquid.jsx'
import StatusChip from './StatusChip.jsx'
import { readStatus } from '../data/status.js'
import './observation.css'

/* ==========================================================
   RF-01 / OBSERVATION SHELL — 리디자인 STEP 5
   모든 페이지에 깔리는 공통 틀 (Layout이 한 번만 그림 → 페이지를 옮겨도 접시가 끊기지 않음)
   - 관찰 화면: 화면 전체 배경 + 접시. 메인에서는 또렷, 다른 페이지에서는 흐리게 뒤에 깔림
   - 유리 패널: 오른쪽에 고정. 이름 · 샘플 목록(메뉴) · 상태값
   - 상태 칩: 메인에서 액체에 커서를 올렸을 때만
   home: 지금 메인(/)인지 / selected: 패널에서 어둡게 표시할 메뉴 주소

   이스터에그 (STEP 7-③)
   - DEVIATION: 이비 방울이 예온 액체에 닿으면 S-01이 0.45초 'DEVIATION' (패널 줄 + 칩)
                메인을 1분 방치하면 이비가 다가가 닿고, 닿아 있는 동안 계속
   - FROG: 이비에 커서를 올릴 때마다 2% → 커서가 떠날 때까지 'FROG (분류 보류)'
   - frog 입력 (C): 메인에서 f-r-o-g를 치면 접시 가로선 위에 개구리가 잠깐 앉았다 사라지고,
                    HUD REC 아래에 'Unmodelled input — ignored' (인트로 개구리 예외와 같은 문구)
   테스트: ?lab&egg=frog (FROG 항상) / ?lab&egg=idle (방치 5초)
   ========================================================== */
const FROG_CHANCE = 0.02
const FLASH_MS = 450
const FROG_SIGHT_MS = 1600
const forceFrog = () => /[?&]egg=frog\b/.test(window.location.search)
export default function ObsShell({ home, selected }) {
  const [hover, setHover] = useState(null) // 'yeon' | 'evie' | null
  const [frog, setFrog] = useState(false)  // 이번에 이비에 올린 커서가 FROG를 뽑았는지
  const [flash, setFlash] = useState(false)
  const [hold, setHold] = useState(false)
  const flashTimer = useRef(0)

  // 이비에 새로 올라갈 때마다 한 번 뽑음 (머무는 동안은 그대로)
  const onHover = useCallback((id) => {
    setHover(id)
    if (id === 'evie') setFrog(forceFrog() || Math.random() < FROG_CHANCE)
  }, [])

  const onDeviation = useCallback((k) => {
    if (k === 'flash') {
      setFlash(true)
      clearTimeout(flashTimer.current)
      flashTimer.current = setTimeout(() => setFlash(false), FLASH_MS)
    } else setHold(k === 'hold')
  }, [])
  useEffect(() => () => clearTimeout(flashTimer.current), [])

  // C: 메인에서 f-r-o-g 입력 (글 쓰는 칸 안에서는 무시)
  const [sight, setSight] = useState(false)
  useEffect(() => {
    if (!home) return
    let typed = ''
    let timer = 0
    const onKey = (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey || e.key.length !== 1) return
      if (e.target.closest?.('input, textarea, [contenteditable]')) return
      typed = (typed + e.key.toLowerCase()).slice(-4)
      if (typed !== 'frog') return
      typed = ''
      clearTimeout(timer)
      setSight(true)
      document.documentElement.classList.add('rf-egg-frog')
      timer = setTimeout(() => {
        setSight(false)
        document.documentElement.classList.remove('rf-egg-frog')
      }, FROG_SIGHT_MS)
    }
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('keydown', onKey)
      clearTimeout(timer)
      setSight(false)
      document.documentElement.classList.remove('rf-egg-frog')
    }
  }, [home])

  const yeonKey = home && (flash || hold) ? 'deviation' : null
  const live = home && hover ? hover : null
  const status = live ? readStatus(live, live === 'yeon' ? yeonKey : frog ? 'frog' : null) : null
  // 커서가 없어도 패널 줄에는 보임
  const alert = yeonKey ? readStatus('yeon', yeonKey) : null

  return (
    <>
      {/* 관찰 화면: 화면 끝까지 깔리고 패널 뒤로도 이어짐 */}
      <section
        className={`rf-view${home ? '' : ' is-behind'}`}
        aria-label={home ? 'Live observation' : undefined}
        aria-hidden={home ? undefined : true}
      >
        <div className="rf-view__stage">
          <div className="rf-dish" aria-hidden="true">
            <DishLiquid onHover={onHover} onDeviation={onDeviation} active={home} />
            <span className="rf-dish__rim" />
            {/* C: 인트로와 같은 개구리 실루엣 */}
            <svg className={`rf-dish__frog${sight ? ' is-on' : ''}`} viewBox="0 0 40 30" aria-hidden="true">
              <g fill="currentColor">
                <circle cx="13" cy="7" r="4.5" />
                <circle cx="27" cy="7" r="4.5" />
                <ellipse cx="20" cy="17" rx="13" ry="9" />
                <ellipse cx="7" cy="26" rx="6" ry="3" />
                <ellipse cx="33" cy="26" rx="6" ry="3" />
              </g>
            </svg>
          </div>
        </div>
      </section>

      <ObsPanel selected={selected} hover={status} alert={alert} />
      <StatusChip status={status} />
    </>
  )
}
