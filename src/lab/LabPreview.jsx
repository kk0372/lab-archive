import Intro from './components/Intro.jsx'
import ObsPanel from './components/ObsPanel.jsx'
import DishLiquid from './components/DishLiquid.jsx'
import './components/observation.css'

/* ──────────────────────────────────────────────
   메인(/): 관찰 화면(전체) + 떠 있는 유리 패널
   리디자인 STEP 1~3 — 접시 안 액체는 DishLiquid
   ────────────────────────────────────────────── */
export default function LabPreview() {
  return (
    <>
      <Intro />

      <main className="rf-obs">
        {/* 관찰 화면: 화면 끝까지 깔리고 패널 뒤로도 이어짐 */}
        <section className="rf-view" aria-label="Live observation">
          <div className="rf-view__stage">
            <div className="rf-dish" aria-hidden="true">
              <DishLiquid />
              <span className="rf-dish__rim" />
            </div>
          </div>
        </section>

        <ObsPanel />
      </main>
    </>
  )
}
