import Intro from './components/Intro.jsx'

/* ──────────────────────────────────────────────
   메인(/): 관찰 화면 + 유리 패널은 Layout의 ObsShell이 그림 (모든 페이지 공통)
   메인은 그 틀만 보여 주고, 여기서는 인트로만 띄움
   ────────────────────────────────────────────── */
export default function LabPreview() {
  return (
    <>
      <Intro />
      <main className="rf-home" aria-label="RAINFROG_01 observation" />
    </>
  )
}
