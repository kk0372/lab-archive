import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import { Outlet, useLocation, useNavigate } from 'react-router-dom'
import HudFrame from './components/HudFrame.jsx'
import Cursor from './components/Cursor.jsx'
import Menu from './components/Menu.jsx'
import ObsShell from './components/ObsShell.jsx'
import './layout.css'
import { startSmoothScroll, getLenis } from './smooth.js'

/* ──────────────────────────────────────────────
   메뉴 목록: 페이지 이름·순서는 여기서만 고치면 됨
   ────────────────────────────────────────────── */
export const PAGES = [
  { no: '01', path: '/subject/01', title: 'Subject — 서예온', note: 'Profile' },
  { no: '02', path: '/subject/02', title: 'Subject — 이비', note: 'Observation' },
  { no: '03', path: '/interaction', title: 'Interaction', note: 'Timeline' },
  // 04: 학회 홈페이지 자리 (STEP 7-E). 생기기 전까지 눌리지 않음 → soon, 생기면 href(바깥 주소)
  { no: '04', path: '/chronicles', title: 'Chronicles', note: '↗ 준비 중', soon: true },
  { no: '05', path: '/visual', title: 'Visual data', note: 'Commissions', section: 'visual' },
  { no: '06', path: '/logs', title: 'Research logs', note: 'Notes', section: 'logs' },
]

const isAdmin = (path) => path.startsWith('/admin')
/* 전환은 모두 초점 흐림 (관리 화면 포함, 2026-12-13 통일).
   관찰 틀(접시·패널)이 생기거나 없어지는 이동이면 틀도 같이 흐려지며 사라지거나 나타남 */
const shellChange = (from, to) =>
  isAdmin(from) === isAdmin(to) ? null : isAdmin(to) ? 'leave' : 'enter'

const COVER_MS = 420   // 초점이 풀리는 시간 (layout.css의 rf-defocus와 같게)
const REVEAL_MS = 520  // 초점이 맞는 시간 (layout.css의 rf-refocus와 같게)
/* 뒤로·앞으로 가기: 브라우저가 주소를 먼저 바꿔서 '흐려지기' 단계를 할 틈이 없음
   → 완전히 흐린 상태에서 시작해 메뉴 전환 전체 길이(COVER+REVEAL)만큼 천천히 맞춤 (layout.css rf-refocus-pop) */
const POP_MS = COVER_MS + REVEAL_MS

function labelFor(pathname) {
  if (pathname === '/') return '00. Index'
  const p = PAGES.find((x) => pathname === x.path || pathname.startsWith(x.path + '/'))
  if (p) return `${p.no}. ${p.title}`
  if (pathname.startsWith('/admin')) return '00. Admin'
  return '404. No record'
}

/* 패널에서 어둡게 표시할 메뉴 (상세 화면이면 그 목록의 메뉴) */
function selectedFor(pathname) {
  const p = PAGES.find((x) => pathname === x.path || pathname.startsWith(x.path + '/'))
  return p ? p.path : null
}

const TransitionContext = createContext(null)

/* 전환 연출이 붙은 링크. 페이지 안 링크는 앞으로 전부 이걸 씀 */
export function TLink({ to, onClick, children, ...rest }) {
  const go = useContext(TransitionContext)
  const handle = (e) => {
    onClick?.(e)
    if (e.defaultPrevented) return
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
    e.preventDefault()
    go(to)
  }

  return (
    <a href={to} onClick={handle} {...rest}>
      {children}
    </a>
  )
}
/* 코드에서 전환 연출과 함께 이동할 때 (예: 저장 후 목록으로) */
export function useGo() {
  return useContext(TransitionContext)
}

export default function Layout() {
  const location = useLocation()
  const navigate = useNavigate()

  const [phase, setPhase] = useState('idle') // idle | cover | reveal
  const [label, setLabel] = useState('')
  const [seq, setSeq] = useState(0)
  const [frame, setFrame] = useState(null)   // 관찰 틀: leave(관리 화면으로) | enter(관리 화면에서) | null
  const [pop, setPop] = useState(false)       // 뒤로·앞으로 가기로 온 전환인지

  const pathRef = useRef(location.pathname)
  const prevPath = useRef(location.pathname)
  const busy = useRef(false)
  const coverTimer = useRef(0)

  pathRef.current = location.pathname

  /* 링크 클릭 → 초점 풀기 → 페이지 이동 */
  const go = useCallback(
    (to) => {
      const target = to.split('?')[0].split('#')[0]
      if (busy.current || target === pathRef.current) return

      const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
      if (reduced) {
        navigate(to)
        return
      }

      busy.current = true
      setFrame(shellChange(pathRef.current, target))
      setLabel(labelFor(target))
      setPhase('cover')
      setSeq((n) => n + 1)
      coverTimer.current = setTimeout(() => navigate(to), COVER_MS)
    },
    [navigate],
  )

  /* 주소가 바뀌면: 맨 위로 + 초점 맞추기 (뒤로 가기도 여기로 옴) */
  useEffect(() => {
    if (prevPath.current === location.pathname) return
    const from = prevPath.current
    const viaLink = busy.current   // go()로 왔으면 true, 뒤로·앞으로 가기면 false
    prevPath.current = location.pathname
    getLenis()?.scrollTo(0, { immediate: true, force: true })
    window.scrollTo(0, 0)

    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (reduced) {
      busy.current = false
      return
    }

    const isPop = !viaLink
    busy.current = true
    setFrame(shellChange(from, location.pathname))
    setPop(isPop)
    setLabel(labelFor(location.pathname))
    setPhase('reveal')
    setSeq((n) => n + 1)
    const t = setTimeout(() => {
      setPhase('idle')
      setPop(false)
      setFrame(null)
      busy.current = false
    }, isPop ? POP_MS : REVEAL_MS)
    return () => clearTimeout(t)
  }, [location.pathname])

  /* 관찰 화면 + 유리 패널 구성: 관리 화면만 빼고 모든 페이지 */
  const home = location.pathname === '/'
  const shell = !location.pathname.startsWith('/admin')
  useEffect(() => {
    const html = document.documentElement
    html.classList.toggle('rf-shell', shell)
    html.classList.toggle('rf-shell-home', shell && home)
  }, [shell, home])

  /* 초점 흐림 전환: html 클래스로 페이지(.rf-page)와 접시를 흐렸다가 다시 맞춤 (layout.css) */
  useEffect(() => {
    const html = document.documentElement
    const on = phase !== 'idle'
    html.classList.toggle('rf-focus-cover', on && phase === 'cover')
    html.classList.toggle('rf-focus-reveal', on && phase === 'reveal')
    html.classList.toggle('rf-focus-pop', on && phase === 'reveal' && pop)
    html.classList.toggle('rf-frame-leave', on && phase === 'cover' && frame === 'leave')
    html.classList.toggle('rf-frame-enter', on && phase === 'reveal' && frame === 'enter')
  }, [frame, phase, seq, pop])

  useEffect(() => () => clearTimeout(coverTimer.current), [])
  useEffect(() => startSmoothScroll(), [])

  return (
    <TransitionContext.Provider value={go}>
      <HudFrame shell={shell} />
      <Cursor />
      <Menu
        pages={PAGES}
        go={go}
        current={location.pathname}
        label={labelFor(location.pathname)}
      />

      {shell && <ObsShell home={home} selected={selectedFor(location.pathname)} />}

      <div className="rf-page">
        <Outlet />
      </div>

      {phase !== 'idle' && (
        <div key={seq} className={`rf-refocus is-${phase}${pop ? ' is-pop' : ''}`} aria-hidden="true">
          <span>(Refocus) ×40</span>
          <b>→ {label}</b>
        </div>
      )}

    </TransitionContext.Provider>
  )
}