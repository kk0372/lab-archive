import { useEffect, useRef } from 'react'

/* ──────────────────────────────────────────────
   액체에 커서를 올리면 커서 옆에 뜨는 상태 칩
   "(S-01) : STABLE" / "서예온 · 편차 허용 범위 내"
   status: readStatus()의 결과 또는 null
   ────────────────────────────────────────────── */
export default function StatusChip({ status }) {
  const ref = useRef(null)
  const last = useRef(status)
  if (status) last.current = status   // 사라지는 동안에도 글자는 유지
  const s = last.current

  useEffect(() => {
    let raf = 0
    let x = 0
    let y = 0
    const place = () => {
      raf = 0
      if (ref.current) ref.current.style.transform = `translate3d(${x}px, ${y}px, 0)`
    }
    const onMove = (e) => {
      x = e.clientX
      y = e.clientY
      if (!raf) raf = requestAnimationFrame(place)
    }
    window.addEventListener('pointermove', onMove, { passive: true })
    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('pointermove', onMove)
    }
  }, [])

  return (
    <div ref={ref} className={`rf-statuschip${status ? ' is-on' : ''}`} aria-hidden="true">
      {s && (
        <div className={`rf-statuschip__body rf-statuschip__body--${s.id}`}>
          <b className="rf-statuschip__head">
            ({s.code}) : {s.label}
          </b>
          <span className="rf-statuschip__note">
            {s.name} · {s.note}
          </span>
        </div>
      )}
    </div>
  )
}
