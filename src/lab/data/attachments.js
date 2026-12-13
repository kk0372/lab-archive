/* ==========================================================
   RF-01 / Research logs 첨부 (글 로그 · 메모) — 리디자인 STEP 7-A
   DB: supabase/step7-attachments.sql
   - 방문자는 표를 직접 못 읽음 → 목록은 attachmentStubs, 본문은 openAttachment
   - 잠긴 첨부는 그 첨부의 비밀번호만 통함 (사이트 공통 열람 코드로는 안 열림)
   - 한 번 연 비밀번호는 이 탭을 닫기 전까지 기억 (sessionStorage)
   ========================================================== */
import { supabase, savedCode, uploadImage, removeImages, pad2, pad4 } from './api.js'

export const KINDS = {
  note: { label: 'Log', name: '글 로그' },
  memo: { label: 'Memo', name: '메모' },
}

/* RF-01-L/0012 (글 로그) · RF-01-M/0013 (메모) */
export const attachCode = (a) => `RF-01-${a.kind === 'note' ? 'L' : 'M'}/${pad4(a.id)}`
/* 같은 기록 안에서의 번호: Log 01 · Memo 02 */
export const attachLabel = (a, n) => `${KINDS[a.kind].label} ${pad2(n)}`

const PASS_KEY = 'rf-attach-pass'   // { [첨부 id]: 비밀번호 }

function readPasses() {
  try {
    return JSON.parse(sessionStorage.getItem(PASS_KEY) || '{}')
  } catch {
    return {}
  }
}
function rememberPass(id, pass) {
  try {
    const all = readPasses()
    all[id] = pass
    sessionStorage.setItem(PASS_KEY, JSON.stringify(all))
  } catch {
    /* 저장 못 해도 동작에는 문제없음 (다음에 다시 물어볼 뿐) */
  }
}
export const savedPass = (id) => readPasses()[id] ?? null
export function forgetPass(id) {
  try {
    const all = readPasses()
    delete all[id]
    sessionStorage.setItem(PASS_KEY, JSON.stringify(all))
  } catch {
    /* 무시 */
  }
}

/* 첨부 목록 (본문 없음). 기록 id별로 묶어서 돌려줌: Map<log_id, stub[]>
   classified 기록의 첨부는 공통 열람 코드를 연 탭에서만 보임 */
export async function fetchAttachmentStubs() {
  const { data, error } = await supabase.rpc('attachment_stubs', { code: savedCode() })
  if (error) throw error
  const byLog = new Map()
  for (const s of data ?? []) {
    if (!byLog.has(s.log_id)) byLog.set(s.log_id, [])
    byLog.get(s.log_id).push(s)
  }
  return byLog
}

/* 첨부 열기. pass를 안 주면 이 탭에서 전에 맞힌 비밀번호를 씀
   결과: { ok: true, item } | { ok: false, reason: 'denied' | 'missing' | 'error' } */
export async function openAttachment(id, pass) {
  const tryPass = pass ?? savedPass(id)
  const { data, error } = await supabase.rpc('open_attachment', {
    aid: id,
    pass: tryPass,
    code: savedCode(),
  })
  if (error) {
    if (error.code === '28000') return { ok: false, reason: 'denied' }
    if (error.code === 'P0002') return { ok: false, reason: 'missing' }
    console.warn('[RF-01] attachment open failed:', error)
    return { ok: false, reason: 'error' }
  }
  const item = Array.isArray(data) ? data[0] : data
  if (!item) return { ok: false, reason: 'missing' }
  if (tryPass) rememberPass(id, tryPass)
  return { ok: true, item }
}

/* ── 주인용 (관리 화면) ── */

/* 기록 하나의 첨부 전부 (본문 포함, 주인만) */
export async function fetchAttachmentsOf(logId) {
  const { data, error } = await supabase
    .from('attachments')
    .select('*')
    .eq('log_id', logId)
    .order('kind')
    .order('sort')
    .order('id')
  if (error) throw error
  return data ?? []
}

const FIELDS = ['log_id', 'kind', 'title', 'body', 'images', 'subjects', 'sort', 'title_hidden', 'hint']

/* 저장 (id 없으면 새로). 비밀번호는 lock으로 따로:
   lock === undefined → 그대로 / null 또는 '' → 잠금 해제 / 문자열 → 그 비밀번호로 잠금 */
export async function saveAttachment(id, fields, lock) {
  const payload = {}
  for (const k of FIELDS) if (k in fields) payload[k] = fields[k]
  const q = id
    ? supabase.from('attachments').update(payload).eq('id', id)
    : supabase.from('attachments').insert(payload)
  const { data, error } = await q.select().single()
  if (error) throw error
  if (lock !== undefined) {
    const { error: lockError } = await supabase.rpc('set_attachment_lock', {
      aid: data.id,
      pass: lock || null,
    })
    if (lockError) throw lockError
    data.locked = !!lock
  }
  return data
}

/* 새 이미지까지 함께 저장 (api.js commitPost와 같은 순서: 올리기 → 저장 → 뺀 이미지 삭제) */
export async function commitAttachment(id, fields, items, original = [], lock, onProgress) {
  const fresh = items.filter((i) => i.kind === 'new')
  const uploaded = new Map()
  try {
    for (let i = 0; i < fresh.length; i += 1) {
      onProgress?.({ done: i, total: fresh.length })
      uploaded.set(fresh[i].key, await uploadImage(fresh[i].file, 'logs'))
    }
    onProgress?.({ done: fresh.length, total: fresh.length })
  } catch (err) {
    await removeImages([...uploaded.values()])
    throw err
  }

  const images = items.map((i) => (i.kind === 'new' ? uploaded.get(i.key) : i.path))
  let row
  try {
    row = await saveAttachment(id, { ...fields, images }, lock)
  } catch (err) {
    await removeImages([...uploaded.values()])
    throw err
  }
  const dropped = original.filter((p) => !images.includes(p))
  if (dropped.length) await removeImages(dropped)
  return row
}

/* 삭제 (이미지도 같이) */
export async function deleteAttachment(item) {
  const { error } = await supabase.from('attachments').delete().eq('id', item.id)
  if (error) throw error
  await removeImages(item.images ?? [])
}

/* ==========================================================
   날짜 기준 (STEP 7 후속 A): 첨부는 기록에 붙어 있지만 화면에서는 그날(DAY) 아래로 모아 보여줌
   ========================================================== */
const KIND_ORDER = { note: 0, memo: 1 }

/* 그날 기록들의 첨부를 한 줄로: 글 로그 먼저, 기록 시각 순, 그 안에서 sort 순.
   lists = 기록별 첨부 목록 (기록 시각 순서대로). 결과 [{ a, label }] (Log 01 · Memo 01 …) */
export function orderDay(lists) {
  const flat = lists.flatMap((list, e) => (list ?? []).map((a) => ({ a, e })))
  flat.sort(
    (x, y) =>
      KIND_ORDER[x.a.kind] - KIND_ORDER[y.a.kind] || x.e - y.e || x.a.sort - y.a.sort || x.a.id - y.a.id,
  )
  const count = { note: 0, memo: 0 }
  return flat.map(({ a }) => {
    count[a.kind] += 1
    return { a, label: attachLabel(a, count[a.kind]) }
  })
}

/* 이 브라우저 시간 기준 날짜 'YYYY-MM-DD' (Logs 화면의 날짜 칸과 같은 기준) */
export function dayKey(iso) {
  const d = new Date(iso)
  const p = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

/* 날짜 자리: 제목·본문이 없는 기록 = 그날에 첨부만 붙이기 위한 자리 (화면에 기록으로 안 보임) */
export const isHolder = (r) => !r.locked && !(r.title ?? '').trim() && !(r.body ?? '').trim()

/* 그날의 날짜 자리를 찾고, 없으면 만듦 (주인만). dateKey = 'YYYY-MM-DD' (이 브라우저 시간 기준) */
/* 첨부가 하나도 안 남은 날짜 자리를 지움 (본문 있는 기록은 절대 안 지움). 지웠으면 true */
export async function dropEmptyHolder(logId) {
  const { data: post, error } = await supabase
    .from('posts')
    .select('id, section, title, body')
    .eq('id', logId)
    .maybeSingle()
  if (error || !post || post.section !== 'logs' || !isHolder(post)) return false
  const { count, error: e2 } = await supabase
    .from('attachments')
    .select('id', { count: 'exact', head: true })
    .eq('log_id', logId)
  if (e2 || count) return false
  const { error: e3 } = await supabase.from('posts').delete().eq('id', logId)
  return !e3
}

export async function ensureDayHolder(dateKey) {
  const start = new Date(`${dateKey}T00:00:00`)
  const end = new Date(start)
  end.setDate(end.getDate() + 1)
  const { data, error } = await supabase
    .from('posts')
    .select('id, title, body')
    .eq('section', 'logs')
    .gte('observed_at', start.toISOString())
    .lt('observed_at', end.toISOString())
  if (error) throw error
  const found = (data ?? []).find((r) => isHolder(r))
  if (found) return found.id
  const { data: row, error: e2 } = await supabase
    .from('posts')
    .insert({ section: 'logs', title: '', body: '', observed_at: start.toISOString(), access: 'public' })
    .select('id')
    .single()
  if (e2) throw e2
  return row.id
}
