/* ==========================================================
   RF-01 / 관리: 기록에 붙은 글 로그 · 메모 목록 — 리디자인 STEP 7-D
   기록 편집 화면(AdminEditor, logs) 아래에 붙음. 쓰기는 AttachEditor 화면에서
   ========================================================== */
import { useEffect, useState } from 'react'
import { TLink } from '../Layout.jsx'
import { pad2, fmtDateTime } from '../data/api.js'
import {
  KINDS,
  fetchAttachmentsOf,
  saveAttachment,
  deleteAttachment,
  attachCode,
  attachLabel,
} from '../data/attachments.js'
import './attachments-admin.css'

export default function AttachmentsAdmin({ logId, from }) {
  const [list, setList] = useState(null) // null = 불러오는 중
  const [busy, setBusy] = useState(false)
  const [confirm, setConfirm] = useState(null) // 지울 id (한 번 더 누르면 삭제)
  const [msg, setMsg] = useState({ text: '', alert: false })

  const load = () =>
    fetchAttachmentsOf(logId)
      .then(setList)
      .catch((err) => {
        console.warn('[RF-01] attachments unavailable:', err)
        setList([])
        setMsg({ text: 'Retrieval failed — reload to retry.', alert: true })
      })

  useEffect(() => {
    load()
  }, [logId]) // eslint-disable-line react-hooks/exhaustive-deps

  const groups = ['note', 'memo'].map((kind) => ({
    kind,
    items: (list ?? []).filter((a) => a.kind === kind).sort((a, b) => a.sort - b.sort || a.id - b.id),
  }))

  /* 순서 바꾸기: 같은 종류 안에서 위·아래와 자리 바꿈 (sort를 0,1,2…로 다시 매김) */
  const move = async (kind, idx, dir) => {
    const items = groups.find((g) => g.kind === kind).items
    const j = idx + dir
    if (busy || j < 0 || j >= items.length) return
    const next = [...items]
    ;[next[idx], next[j]] = [next[j], next[idx]]
    setBusy(true)
    try {
      await Promise.all(
        next.map((a, i) => (a.sort === i ? null : saveAttachment(a.id, { sort: i }))).filter(Boolean),
      )
      await load()
      setMsg({ text: 'Order saved.', alert: false })
    } catch (err) {
      console.warn('[RF-01] reorder failed:', err)
      setMsg({ text: 'Reorder failed.', alert: true })
    }
    setBusy(false)
  }

  const remove = async (a, label) => {
    if (confirm !== a.id) {
      setConfirm(a.id)
      return
    }
    setBusy(true)
    try {
      await deleteAttachment(a)
      setConfirm(null)
      await load()
      setMsg({ text: `${label} deleted.`, alert: false })
    } catch (err) {
      console.warn('[RF-01] delete failed:', err)
      setMsg({ text: 'Delete failed.', alert: true })
    }
    setBusy(false)
  }

  const q = from ? `?from=${encodeURIComponent(from)}` : ''

  return (
    <section className="rf-attadm" aria-labelledby="rf-attadm-title">
      <div className="rf-attadm__head">
        <p className="rf-label rf-admin__caption" id="rf-attadm-title">
          (Attachments) · {list ? pad2(list.length) : '··'}
        </p>
        <div className="rf-attadm__add">
          <TLink to={`/admin/logs/${logId}/attach/new?kind=note${q ? `&${q.slice(1)}` : ''}`} className="rf-label rf-attadm__new">
            + Log
          </TLink>
          <TLink to={`/admin/logs/${logId}/attach/new?kind=memo${q ? `&${q.slice(1)}` : ''}`} className="rf-label rf-attadm__new">
            + Memo
          </TLink>
        </div>
      </div>

      {list === null ? (
        <p className="rf-label rf-admin__loading">Retrieving attachments…</p>
      ) : list.length === 0 ? (
        <p className="rf-label rf-attadm__empty">No logs or memos attached to this entry.</p>
      ) : (
        groups.map(
          (g) =>
            g.items.length > 0 && (
              <div key={g.kind} className="rf-attadm__group">
                <p className="rf-label">{KINDS[g.kind].name} · {pad2(g.items.length)}</p>
                <ol className="rf-attadm__list">
                  {g.items.map((a, i) => {
                    const label = attachLabel(a, i + 1)
                    return (
                      <li key={a.id} className="rf-attadm__row">
                        <span className="rf-label rf-mono rf-attadm__no">{label}</span>
                        <span className="rf-attadm__title">
                          {a.title || <i className="is-dim">{a.kind === 'memo' ? '(No title)' : '(Untitled)'}</i>}
                          <span className="rf-label rf-mono rf-attadm__meta">
                            {attachCode(a)} · {fmtDateTime(a.updated_at)}
                            {a.locked && ' · Locked'}
                            {a.title_hidden && ' · Title hidden'}
                            {a.images?.length ? ` · ${pad2(a.images.length)} img` : ''}
                          </span>
                        </span>
                        <span className="rf-attadm__acts">
                          <button type="button" className="rf-label" onClick={() => move(g.kind, i, -1)} disabled={busy || i === 0} aria-label={`Move ${label} up`}>↑</button>
                          <button type="button" className="rf-label" onClick={() => move(g.kind, i, 1)} disabled={busy || i === g.items.length - 1} aria-label={`Move ${label} down`}>↓</button>
                          <TLink to={`/admin/logs/${logId}/attach/${a.id}${q}`} className="rf-label">Edit</TLink>
                          <button
                            type="button"
                            className={`rf-label${confirm === a.id ? ' is-warn' : ''}`}
                            onClick={() => remove(a, label)}
                            onBlur={() => confirm === a.id && setConfirm(null)}
                            disabled={busy}
                          >
                            {confirm === a.id ? 'Delete? — click again' : 'Delete'}
                          </button>
                        </span>
                      </li>
                    )
                  })}
                </ol>
              </div>
            ),
        )
      )}

      <p className={`rf-label rf-admin__msg${msg.alert ? ' is-alert' : ''}`} role="status" aria-live="polite">
        {msg.text}
      </p>
    </section>
  )
}
