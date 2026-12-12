/* ==========================================================
   RF-01 / 상태 표 — 리디자인 STEP 4
   ----------------------------------------------------------
   접시의 액체에 커서를 올리면 뜨는 상태값.
   칩 "(S-01) : STABLE" + 아랫줄, 패널 줄 "(S-01) : STABLE"이 모두 여기서 읽음.

   2-7 이스터에그 때는 states에 드문 상태만 추가하면 됨. 예:
     deviation: { label: 'DEVIATION', note: '측정 오차' }
     frog:      { label: 'FROG (분류 보류)', note: '재측정 필요' }
   그리고 readStatus()에서 언제 그 상태를 고를지만 정하면 됨.
   ========================================================== */

export const STATUS = {
  yeon: {
    code: 'S-01',
    name: '서예온',
    base: 'stable',
    states: {
      stable: { label: 'STABLE', note: '편차 허용 범위 내' },
    },
  },
  evie: {
    code: 'S-02',
    name: '이비',           // 패널·칩에서는 짧게 (프로필 이름은 subjects.js)
    base: 'anomaly',
    states: {
      anomaly: { label: 'ANOMALY', note: '분류 기준 밖' },
    },
  },
}

/* id('yeon' | 'evie')의 지금 상태 → { id, code, name, key, label, note } */
export function readStatus(id) {
  const t = STATUS[id]
  if (!t) return null
  const key = t.base
  return { id, code: t.code, name: t.name, key, ...t.states[key] }
}
