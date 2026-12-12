import { useState } from 'react'
import Intro from './components/Intro.jsx'
import ObsPanel from './components/ObsPanel.jsx'
import DishLiquid from './components/DishLiquid.jsx'
import StatusChip from './components/StatusChip.jsx'
import { readStatus } from './data/status.js'
import './components/observation.css'

/* ──────────────────────────────────────────────
   메인(/): 관찰 화면(전체) + 떠 있는 유리 패널
   리디자인 STEP 1~4 — 접시 안 액체는 DishLiquid, 올리면 상태 칩
   ────────────────────────────────────────────── */
export default function LabPreview() {
  const [hover, setHover] = useState(null) // 'yeon' | 'evie' | null
  const status = hover ? readStatus(hover) : null

  return (
    <>
      <Intro />

      <main className="rf-obs">
        {/* 관찰 화면: 화면 끝까지 깔리고 패널 뒤로도 이어짐 */}
        <section className="rf-view" aria-label="Live observation">
          <div className="rf-view__stage">
            <div className="rf-dish" aria-hidden="true">
              <DishLiquid onHover={setHover} />
              <span className="rf-dish__rim" />
            </div>
          </div>
        </section>

        <ObsPanel hover={status} />
      </main>

      <StatusChip status={status} />
    </>
  )
}
