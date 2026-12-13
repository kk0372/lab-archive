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
      // 폰: 손가락에 가리지 않게 칩을 손가락 위로 (CSS html.rf-touch), 화면 오른쪽 밖으로 안 나가게
      if (e.pointerType === 'touch') x = Math.min(x, window.innerWidth - 230)
      if (!raf) raf = requestAnimationFrame(place)
    }
    window.addEventListener('pointermove', onMove, { passive: true })
    window.addEventListener('pointerdown', onMove, { passive: true })   // 폰은 누르기만 하고 안 움직일 수도
    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerdown', onMove)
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
