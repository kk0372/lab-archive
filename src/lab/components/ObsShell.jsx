import { useState } from 'react'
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
   ========================================================== */
export default function ObsShell({ home, selected }) {
  const [hover, setHover] = useState(null) // 'yeon' | 'evie' | null
  const live = home && hover ? hover : null
  const status = live ? readStatus(live) : null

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
            <DishLiquid onHover={setHover} active={home} />
            <span className="rf-dish__rim" />
          </div>
        </div>
      </section>

      <ObsPanel selected={selected} hover={status} />
      <StatusChip status={status} />
    </>
  )
}
