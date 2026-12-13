/* ==========================================================
   RF-01 / 상태 표 — 리디자인 STEP 4
   ----------------------------------------------------------
   접시의 액체에 커서를 올리면 뜨는 상태값.
   칩 "(S-01) : STABLE" + 아랫줄, 패널 줄 "(S-01) : STABLE"이 모두 여기서 읽음.

   이스터에그 (STEP 7-③) — 드문 상태는 states에, 언제 고를지는 ObsShell이 정함
     deviation: 이비 방울이 예온 액체에 닿을 때 잠깐 / 오래 방치하면 닿아 있는 동안
     frog:      이비에 커서를 올릴 때마다 2% (커서가 떠날 때까지 유지)
   ========================================================== */

export const STATUS = {
  yeon: {
    code: 'S-01',
    name: '서예온',
    base: 'stable',
    states: {
      stable: { label: 'STABLE', note: '편차 허용 범위 내' },
      deviation: { label: 'DEVIATION', note: '측정 오차' },
    },
  },
  evie: {
    code: 'S-02',
    name: '이비',           // 패널·칩에서는 짧게 (프로필 이름은 subjects.js)
    base: 'anomaly',
    states: {
      anomaly: { label: 'ANOMALY', note: '분류 기준 밖' },
      frog: { label: 'FROG (분류 보류)', short: 'FROG', note: '재측정 필요' },
    },
  },
}

/* id('yeon' | 'evie')의 지금 상태 → { id, code, name, key, label, note }
   short: 패널 줄처럼 좁은 곳에 쓰는 짧은 이름 (없으면 label)
   key: 드문 상태를 고를 때만 ('deviation' | 'frog'). 그 사람에게 없는 상태면 기본값 */
export function readStatus(id, key) {
  const t = STATUS[id]
  if (!t) return null
  if (!key || !t.states[key]) key = t.base
  return { id, code: t.code, name: t.name, key, ...t.states[key] }
}
