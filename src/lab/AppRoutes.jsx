import { Routes, Route, Navigate } from 'react-router-dom'
import './styles/tokens.css'
import './styles/global.css'
import Layout, { PAGES, TLink } from './Layout.jsx'
import LabPreview from './LabPreview.jsx'
import Admin from './pages/Admin.jsx'
import AdminList from './pages/AdminList.jsx'
import AdminEditor from './pages/AdminEditor.jsx'
import AttachEditor from './pages/AttachEditor.jsx'   // 글 로그·메모 쓰기 (STEP 7-D)
import Visual from './pages/Visual.jsx'
import VisualDetail from './pages/VisualDetail.jsx'
import Logs from './pages/Logs.jsx'
import LogNote from './pages/LogNote.jsx'      // 글 로그 읽기 (STEP 7-C)
import SubjectProfile from './pages/SubjectProfile.jsx'
import Interaction from './pages/Interaction.jsx'   // ④ 두 줄 기록

const ph = {
  main: {
    minHeight: '100svh',
    display: 'flex',
    flexDirection: 'column',
    justifyContent: 'space-between',
    paddingTop: 'calc(var(--hud-inset) + var(--hud-ruler) + var(--sp-4) + 40px)',
    paddingBottom: 'calc(var(--hud-veil-height) + var(--sp-2))',
  },
  top: { display: 'flex', justifyContent: 'space-between', gap: 'var(--sp-3)' },
  title: { fontSize: 'clamp(2.5rem, 9cqi, 7rem)', marginBlock: 'var(--sp-5) var(--sp-3)' },
}

/* 임시 페이지: 각 페이지를 만들 때마다 진짜로 교체 */
function Placeholder({ no, title, note }) {
  return (
    <main className="rf-container" style={ph.main}>
      <div style={ph.top}>
        <TLink to="/" className="rf-label">← RF-01</TLink>
        <span className="rf-label">({no}) {note}</span>
      </div>
      <div>
        <h1 className="rf-display" style={ph.title}>{title}</h1>
        <p className="rf-label">Under construction — pending observation</p>
      </div>
    </main>
  )
}

/* 완성된 메뉴 페이지: 하나씩 늘어날 때마다 여기에 추가 */
const BUILT = {
  '/visual': <Visual />,
  '/logs': <Logs />,
  '/subject/01': <SubjectProfile key="yeon" id="yeon" />,
  '/subject/02': <SubjectProfile key="evie" id="evie" />,
  '/interaction': <Interaction />,
}

export default function AppRoutes() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<LabPreview />} />

        {PAGES.map((p) => (
          <Route key={p.path} path={p.path} element={BUILT[p.path] ?? <Placeholder {...p} />} />
        ))}

        {/* 상세 화면 */}
        <Route path="/visual/:id" element={<VisualDetail />} />
        {/* 옛 Chronicles 글 주소 → Research logs (STEP 7-E) */}
        <Route path="/chronicles/:id" element={<Navigate to="/logs" replace />} />
        <Route path="/logs/note/:id" element={<LogNote />} />

        {/* 관리 */}
        <Route path="/admin" element={<Admin />} />
        <Route path="/admin/:section" element={<AdminList />} />
        <Route path="/admin/:section/new" element={<AdminEditor />} />
        <Route path="/admin/:section/:id" element={<AdminEditor />} />
        <Route path="/admin/logs/:id/attach/:aid" element={<AttachEditor />} />

        <Route
          path="*"
          element={<Placeholder no="404" title="No record" note="Not found" />}
        />
      </Route>
    </Routes>
  )
}