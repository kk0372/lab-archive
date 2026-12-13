/* ==========================================================
   RF-01 / 관리: 글 로그 · 메모 쓰기 — 리디자인 STEP 7-D
   /admin/logs/:logId/attach/new?kind=note|memo · /admin/logs/:logId/attach/:aid
   - 본문은 HTML. 서식 버튼 · 이미지 올리기 · 영상/음악 주소 → iframe · 미리보기
   - 잠금: 비밀번호(이 첨부만) · 힌트 · 목록에서 제목 숨기기
   - 임시 저장: 쓰는 중인 내용을 이 브라우저에 자동 보관 (저장하면 지움)
   ========================================================== */
import { useEffect, useMemo, useRef, useState } from 'react'
import { useParams, useSearchParams } from 'react-router-dom'
import { TLink, useGo } from '../Layout.jsx'
import {
  fetchPost,
  uploadImage,
  removeImages,
  checkImageFile,
  dayLabel,
  fmtDateTime,
  pad2,
  pad4,
} from '../data/api.js'
import { processImage } from '../data/resize.js'
import { useAuth } from '../data/auth.js'
import {
  KINDS,
  fetchAttachmentsOf,
  saveAttachment,
  attachCode,
  dayKey,
  ensureDayHolder,
  dropEmptyHolder,
} from '../data/attachments.js'
import { sanitizeHtml, embedFromUrl, storagePathsIn, htmlText, EMBED_HOSTS } from '../data/html.js'
import './admin.css'
import './editor.css'
import './attach-editor.css'

const SUBJECTS = [
  { id: 'yeon', label: '서예온', code: 'S-01' },
  { id: 'evie', label: '이비', code: 'S-02' },
]

// day: 붙을 날짜 'YYYY-MM-DD' — 바꿔서 저장하면 그날의 날짜 자리로 옮김
const EMPTY = { kind: 'note', title: '', body: '', subjects: [], title_hidden: false, hint: '', day: '' }
const fromRow = (a) => ({
  kind: a.kind,
  title: a.title ?? '',
  body: a.body ?? '',
  subjects: a.subjects ?? [],
  title_hidden: !!a.title_hidden,
  hint: a.hint ?? '',
})

/* 임시 저장 */
const draftKey = (logId, aid, kind) => `rf-attach-draft:${logId}:${aid ?? `new-${kind}`}`
function readDraft(key) {
  try {
    return JSON.parse(localStorage.getItem(key) || 'null')
  } catch {
    return null
  }
}
function writeDraft(key, form) {
  try {
    localStorage.setItem(key, JSON.stringify({ at: new Date().toISOString(), form }))
  } catch {
    /* 공간 부족 등: 임시 저장만 안 될 뿐 */
  }
}
function dropDraft(key) {
  try {
    localStorage.removeItem(key)
  } catch {
    /* 무시 */
  }
}

/* 서식 버튼: 선택한 글자를 감싸거나, 커서 자리에 넣음 */
const TOOLS = [
  { id: 'p', label: '¶', title: 'Paragraph', wrap: ['<p>', '</p>'] },
  { id: 'h2', label: 'H2', title: 'Heading', wrap: ['<h2>', '</h2>'] },
  { id: 'b', label: 'B', title: 'Bold', wrap: ['<strong>', '</strong>'] },
  { id: 'i', label: 'I', title: 'Italic', wrap: ['<em>', '</em>'] },
  { id: 'mark', label: 'Hl', title: 'Highlight', wrap: ['<mark>', '</mark>'] },
  { id: 's', label: 'S', title: 'Strike', wrap: ['<del>', '</del>'] },
  { id: 'q', label: '“ ”', title: 'Quote', wrap: ['<blockquote>', '</blockquote>'] },
  { id: 'br', label: '↵', title: 'Line break', insert: '<br>' },
  { id: 'hr', label: '—', title: 'Divider', insert: '\n\n<hr>\n\n' },
  { id: 'a', label: 'Link', title: 'Link', link: true },
]

function Gate({ title, text, blink = false, to, linkText }) {
  return (
    <main className="rf-admin">
      <div className="rf-admin__top">
        <span className="rf-label">(00) Attachment</span>
        <span className="rf-label">RF-01 / 06. Research logs</span>
      </div>
      <h1 className="rf-display rf-admin__title">{title}</h1>
      {to && (
        <div className="rf-recs__bar">
          <TLink to={to} className="rf-label rf-recs__back">{linkText}</TLink>
        </div>
      )}
      <p className={`rf-label ${blink ? 'rf-admin__loading' : 'rf-recs__empty'}`}>{text}</p>
    </main>
  )
}

export default function AttachEditor() {
  const { id, aid: rawAid } = useParams()
  const logId = Number(id)
  const isNew = rawAid === 'new'
  const aid = isNew ? null : Number(rawAid)
  const valid = Number.isInteger(logId) && (isNew || Number.isInteger(aid))
  const [search] = useSearchParams()
  const startKind = search.get('kind') === 'memo' ? 'memo' : 'note'
  const from = search.get('from')
  const logPath = `/admin/logs/${logId}${from ? `?from=${encodeURIComponent(from)}` : ''}`

  const go = useGo()
  const { loading, user, owner } = useAuth()
  const userId = user?.id ?? null

  const [log, setLog] = useState(null)
  const [row, setRow] = useState(null)              // 저장된 첨부 (새 글이면 null)
  const [form, setForm] = useState(null)
  const [savedJson, setSavedJson] = useState('')
  const [missing, setMissing] = useState(false)
  const [draft, setDraft] = useState(null)          // 되살릴 임시 저장 { at, form }
  const [lock, setLock] = useState({ mode: 'keep', pass: '' }) // keep | set | remove
  const [showPass, setShowPass] = useState(false)
  const [view, setView] = useState('write')         // write | preview | split
  const [embed, setEmbed] = useState('')
  const [upload, setUpload] = useState(null)        // { done, total } 이미지 올리는 중
  const [uploaded, setUploaded] = useState([])      // 이번에 올린 이미지 (저장 안 하고 나가면 지움)
  const [status, setStatus] = useState('idle')      // idle | saving | error
  const [message, setMessage] = useState('')
  const [discard, setDiscard] = useState(false)

  const formRef = useRef(null)
  const bodyRef = useRef(null)
  const fileRef = useRef(null)

  const kind = form?.kind ?? startKind
  const dkey = draftKey(logId, aid, isNew ? startKind : kind)
  const lockDirty = lock.mode === 'remove' || (lock.mode === 'set' && lock.pass.length > 0)
  const dirty = form !== null && (JSON.stringify(form) !== savedJson || lockDirty)

  /* 불러오기 */
  useEffect(() => {
    if (!valid || !userId) return
    let alive = true
    setMissing(false)
    setForm(null)
    ;(async () => {
      try {
        const p = await fetchPost(logId)
        if (!alive) return
        if (!p || p.section !== 'logs') return setMissing(true)
        setLog(p)
        const day = dayKey(p.observed_at ?? p.created_at)
        let base = { ...EMPTY, kind: startKind, day }
        let r = null
        if (!isNew) {
          const list = await fetchAttachmentsOf(logId)
          r = list.find((a) => a.id === aid) ?? null
          if (!r) return alive && setMissing(true)
          base = { ...fromRow(r), day }
        }
        if (!alive) return
        setRow(r)
        setForm(base)
        setSavedJson(JSON.stringify(base))
        setLock({ mode: r?.locked ? 'keep' : 'set', pass: '' })
        const d = readDraft(draftKey(logId, aid, startKind))
        if (d?.form && JSON.stringify(d.form) !== JSON.stringify(base)) setDraft(d)
      } catch (err) {
        console.warn('[RF-01] attachment unavailable:', err)
        if (alive) setMissing(true)
      }
    })()
    return () => {
      alive = false
    }
  }, [logId, aid, isNew, valid, userId, startKind])

  /* 임시 저장 (바뀐 게 있을 때만, 0.8초 쉬면) */
  useEffect(() => {
    if (!form || draft) return
    const t = setTimeout(() => {
      if (JSON.stringify(form) !== savedJson) writeDraft(dkey, form)
      else dropDraft(dkey)
    }, 800)
    return () => clearTimeout(t)
  }, [form, savedJson, dkey, draft])

  /* 저장 안 한 변경: 탭 닫기 경고 */
  useEffect(() => {
    if (!dirty) return
    const onUnload = (e) => {
      e.preventDefault()
      e.returnValue = ''
    }
    window.addEventListener('beforeunload', onUnload)
    return () => window.removeEventListener('beforeunload', onUnload)
  }, [dirty])

  /* Cmd/Ctrl + S */
  useEffect(() => {
    const onKey = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
        e.preventDefault()
        formRef.current?.requestSubmit()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  /* 본문 칸 자동 높이 */
  useEffect(() => {
    const el = bodyRef.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${Math.max(el.scrollHeight + 2, 320)}px`
  }, [form?.body, view])

  const preview = useMemo(() => (form ? sanitizeHtml(form.body) : ''), [form?.body]) // eslint-disable-line react-hooks/exhaustive-deps
  const chars = useMemo(() => (form ? htmlText(preview).length : 0), [preview, form])

  /* ── 들어올 수 없는 경우 ── */
  /* 새 첨부를 저장하지 않은 채 다른 곳으로 가도 빈 날짜 자리가 남지 않게.
     (개발 모드의 두 번 마운트에 지워지지 않도록 1초 뒤부터만) */
  useEffect(() => {
    if (!isNew || !valid) return
    let armed = false
    const t = setTimeout(() => {
      armed = true
    }, 1000)
    return () => {
      clearTimeout(t)
      if (armed) dropEmptyHolder(logId).catch(() => {})
    }
  }, [isNew, valid, logId])

  if (!valid) return <Gate title="No record" text="Unknown address." to="/admin/logs" linkText="← Research logs" />
  if (loading) return <Gate title="Attachment" text="Verifying session…" blink />
  if (!user)
    return <Gate title="Restricted" text="Session required — authenticate to edit records." to="/admin" linkText="← Authenticate" />
  if (missing)
    return (
      <Gate
        title="No record"
        text={isNew ? `Entry #${pad4(logId)} not found in Research logs.` : `Attachment #${pad4(aid)} not found on entry #${pad4(logId)}.`}
        to={`/admin/logs/${logId}`}
        linkText="← Entry"
      />
    )
  if (!form) return <Gate title="Attachment" text="Retrieving…" blink />

  /* ── 입력 ── */
  const patch = (next) => {
    setForm((f) => ({ ...f, ...next }))
    setDiscard(false)
  }
  const set = (key) => (e) => patch({ [key]: e.target.value })

  /* 본문 textarea에 넣기 (선택 영역 감싸기 / 커서 자리에 넣기) */
  const insert = (before, after = '', placeholder = '', collapse = false) => {
    const el = bodyRef.current
    const v = form.body
    // 넣기만 하는 것(이미지·영상·구분선)은 선택한 글 뒤에 넣음
    const e = el ? el.selectionEnd : v.length
    const s = collapse ? e : el ? el.selectionStart : v.length
    const picked = v.slice(s, e) || placeholder
    const next = v.slice(0, s) + before + picked + after + v.slice(e)
    patch({ body: next })
    requestAnimationFrame(() => {
      if (!el) return
      el.focus()
      const a = s + before.length
      el.setSelectionRange(a, a + picked.length)
    })
  }

  const onTool = (t) => {
    if (view === 'preview') setView('write')
    if (t.insert) return insert(t.insert, '', '', true)
    if (t.link) {
      const url = window.prompt('Link address (https://…)', 'https://')
      if (!url || !/^(https?:|mailto:|\/)/i.test(url.trim())) return
      return insert(`<a href="${url.trim().replace(/"/g, '&quot;')}">`, '</a>', 'link text')
    }
    insert(t.wrap[0], t.wrap[1])
  }

  const onEmbed = () => {
    const code = embedFromUrl(embed)
    if (!code) {
      setStatus('error')
      setMessage(`Unsupported address — ${EMBED_HOSTS.map((h) => h.name).join(' · ')} only.`)
      return
    }
    if (view === 'preview') setView('write')
    insert(`\n\n${code}\n\n`, '', '', true)
    setEmbed('')
    setStatus('idle')
    setMessage('Embed inserted.')
  }

  const onFiles = async (files) => {
    const list = [...files]
    if (!list.length) return
    const bad = list.map(checkImageFile).find(Boolean)
    if (bad) {
      setStatus('error')
      setMessage(bad)
      return
    }
    setStatus('idle')
    setMessage('')
    const codes = []
    try {
      for (let i = 0; i < list.length; i += 1) {
        setUpload({ done: i, total: list.length })
        const { file } = await processImage(list[i])
        const path = await uploadImage(file, 'logs')
        setUploaded((u) => [...u, path])
        codes.push(`<figure><img src="${path}" alt=""><figcaption></figcaption></figure>`)
      }
      if (view === 'preview') setView('write')
      insert(`\n\n${codes.join('\n\n')}\n\n`, '', '', true)
      setMessage(`${pad2(codes.length)} image${codes.length > 1 ? 's' : ''} uploaded and inserted.`)
    } catch (err) {
      console.warn('[RF-01] image upload failed:', err)
      setStatus('error')
      setMessage('Image upload failed.')
      if (codes.length) insert(`\n\n${codes.join('\n\n')}\n\n`, '', '', true)
    }
    setUpload(null)
    if (fileRef.current) fileRef.current.value = ''
  }

  const leave = async () => {
    // 저장하지 않고 나가면 이번에 올린 이미지는 치움 (저장된 글에 쓰인 건 남김)
    const keep = new Set(row?.images ?? [])
    const orphan = uploaded.filter((p) => !keep.has(p))
    if (orphan.length) removeImages(orphan)
    dropDraft(dkey)
    // 날짜에 붙이려고 막 만든 빈 날짜 자리였으면 지우고 Logs로
    if (isNew && (await dropEmptyHolder(logId).catch(() => false))) {
      go(from && from.startsWith('/logs') ? '/logs' : '/admin/logs')
      return
    }
    go(logPath)
  }


  const onCancel = () => {
    if (dirty && !discard) {
      setDiscard(true)
      return
    }
    leave()
  }

  const onSave = async (e) => {
    e?.preventDefault()
    if (status === 'saving' || upload) return
    if (form.kind === 'note' && !form.title.trim()) {
      setStatus('error')
      setMessage('Title required for a log.')
      return
    }
    if (!form.body.trim()) {
      setStatus('error')
      setMessage('Body required.')
      return
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(form.day ?? '')) {
      setStatus('error')
      setMessage('Pick a day.')
      return
    }
    if (lock.mode === 'set' && lock.pass && lock.pass.length < 4) {
      setStatus('error')
      setMessage('Passphrase must be at least 4 characters.')
      return
    }
    setStatus('saving')
    setMessage('')
    try {
      const images = storagePathsIn(form.body)
      // 날짜를 바꿨으면 그날의 날짜 자리로 (없으면 만듦). 그날 기록이 있어도 기록이 아니라 날짜 자리에 붙임
      const hereDay = dayKey(log.observed_at ?? log.created_at)
      const moving = form.day !== hereDay
      const targetId = moving ? await ensureDayHolder(form.day) : logId
      const fields = {
        log_id: targetId,
        kind: form.kind,
        title: form.title.trim(),
        body: form.body,
        subjects: form.subjects,
        title_hidden: form.title_hidden,
        hint: form.hint.trim(),
        images,
      }
      if (isNew || moving) {
        // 그날 같은 종류의 맨 뒤로
        const others = await fetchAttachmentsOf(targetId)
        fields.sort = others.filter((a) => a.kind === form.kind && a.id !== aid).length
      }
      const lockArg =
        lock.mode === 'remove' ? null : lock.mode === 'set' && lock.pass ? lock.pass : undefined
      const saved = await saveAttachment(aid, fields, lockArg)

      // 본문에서 빠진 이미지 정리 (전에 저장돼 있던 것 + 이번에 올렸다가 지운 것)
      const used = new Set(images)
      const dropped = [...(row?.images ?? []), ...uploaded].filter((p) => !used.has(p))
      if (dropped.length) await removeImages([...new Set(dropped)])

      dropDraft(dkey)
      setSavedJson(JSON.stringify(form))
      setLock({ mode: 'keep', pass: '' })
      setUploaded([])
      setRow(saved)
      setStatus('idle')
      setMessage(`${attachCode(saved)} ${isNew ? 'committed' : 'revised'}.`)
      if (moving) {
        // 원래 날짜 자리가 비었으면 지움 (본문 있는 기록은 그대로)
        const dropped = await dropEmptyHolder(logId).catch(() => false)
        const back = !from || from.startsWith('/logs') ? `/logs?at=${targetId}` : from
        setMessage(`${attachCode(saved)} moved to ${form.day}${dropped ? ' — empty date holder removed' : ''}.`)
        go(`/admin/logs/${targetId}/attach/${saved.id}?from=${encodeURIComponent(back)}`)
      } else if (isNew) {
        go(`/admin/logs/${logId}/attach/${saved.id}${from ? `?from=${encodeURIComponent(from)}` : ''}`)
      }
    } catch (err) {
      console.warn('[RF-01] attachment commit failed:', err)
      setStatus('error')
      setMessage('Commit failed — attachment not saved.')
    }
  }

  const saving = status === 'saving'
  const k = KINDS[form.kind]
  const logWhen = log?.observed_at ?? log?.created_at
  const lockedNow = !!row?.locked

  return (
    <main className="rf-admin rf-edit rf-aed">
      <div className="rf-admin__top">
        <span className="rf-label">(00) {isNew ? `New ${k.label.toLowerCase()}` : 'Revision'}</span>
        <span className="rf-label">RF-01 / 06. Research logs / #{pad4(logId)}</span>
      </div>
      <h1 className="rf-display rf-admin__title">
        {isNew ? `New ${k.label.toLowerCase()}` : attachCode(row)}
      </h1>

      <div className="rf-recs__bar">
        <button
          type="button"
          className={`rf-label rf-recs__back${discard ? ' is-warn' : ''}`}
          onClick={onCancel}
          disabled={saving}
        >
          {discard ? 'Discard changes? — click again' : `← Entry #${pad4(logId)}`}
        </button>
        <span className={`rf-label rf-mono rf-edit__state${dirty ? ' is-dirty' : ''}`}>
          {dirty ? '● Unsaved changes · draft kept in this browser' : 'No changes'}
        </span>
      </div>

      {draft && (
        <div className="rf-aed__draft" role="alert">
          <span className="rf-label">Unsaved draft from {fmtDateTime(draft.at)}</span>
          <button
            type="button"
            className="rf-label"
            onClick={() => {
              setForm(draft.form)
              setDraft(null)
            }}
          >
            Restore →
          </button>
          <button
            type="button"
            className="rf-label"
            onClick={() => {
              dropDraft(dkey)
              setDraft(null)
            }}
          >
            Discard ×
          </button>
        </div>
      )}

      <form ref={formRef} className="rf-edit__grid" onSubmit={onSave} noValidate>
        {/* ── 왼쪽: 정보 + 잠금 ── */}
        <aside className="rf-edit__side">
          <p className="rf-label rf-admin__caption">(Attachment)</p>
          <ul className="rf-spec">
            <li>
              <span className="rf-label">Entry</span>
              <span className="rf-spec__value rf-mono">
                <TLink to={logPath}>#{pad4(logId)}</TLink>
              </span>
            </li>
            <li>
              <span className="rf-label">Stamp</span>
              <span className="rf-spec__value rf-mono">{dayLabel(logWhen)}</span>
            </li>
            <li>
              <span className="rf-label">Day</span>
              <span className="rf-spec__value rf-mono">
                <input
                  className="rf-aed__day"
                  type="date"
                  value={form.day ?? ''}
                  onChange={set('day')}
                  aria-label="Day this attachment belongs to"
                />
              </span>
            </li>
            <li>
              <span className="rf-label">Code</span>
              <span className="rf-spec__value rf-mono">{row ? attachCode(row) : '—'}</span>
            </li>
            <li>
              <span className="rf-label">Revised</span>
              <span className="rf-spec__value rf-mono">{fmtDateTime(row?.updated_at)}</span>
            </li>
            <li>
              <span className="rf-label">Length</span>
              <span className="rf-spec__value rf-mono">{chars.toLocaleString()} chars</span>
            </li>
          </ul>
          {row && (
            <TLink
              to={form.kind === 'note' ? `/logs/note/${row.id}` : `/logs?at=${logId}`}
              className="rf-label rf-aed__live"
            >
              View on site ↗
            </TLink>
          )}

          {/* 잠금 */}
          <fieldset className="rf-aed__lock">
            <legend className="rf-label rf-field__label">(Lock)</legend>
            <p className="rf-label rf-mono rf-aed__lockstate">
              {lockedNow ? '● Locked — own passphrase' : '○ Open — anyone can read'}
            </p>

            {lockedNow && (
              <div className="rf-seg" role="radiogroup" aria-label="Lock">
                {[
                  ['keep', 'Keep'],
                  ['set', 'Change'],
                  ['remove', 'Unlock'],
                ].map(([m, label]) => (
                  <button
                    key={m}
                    type="button"
                    role="radio"
                    aria-checked={lock.mode === m}
                    className={`rf-seg__opt${lock.mode === m ? ' is-on' : ''}`}
                    onClick={() => setLock({ mode: m, pass: '' })}
                  >
                    {label}
                  </button>
                ))}
              </div>
            )}

            {lock.mode === 'set' && (
              <label className="rf-field">
                <span className="rf-label rf-field__label">
                  ({lockedNow ? 'New passphrase' : 'Passphrase — blank = no lock'})
                </span>
                <div className="rf-field__row">
                  <input
                    className="rf-field__input"
                    type={showPass ? 'text' : 'password'}
                    name="attach-passphrase"
                    autoComplete="new-password"
                    spellCheck="false"
                    value={lock.pass}
                    onChange={(e) => setLock({ mode: 'set', pass: e.target.value })}
                    placeholder="≥ 4 characters"
                  />
                  <button type="button" className="rf-label rf-field__toggle" onClick={() => setShowPass((v) => !v)}>
                    {showPass ? 'Hide' : 'Show'}
                  </button>
                </div>
              </label>
            )}
            {lock.mode === 'remove' && (
              <p className="rf-label rf-edit__hint is-warn">Lock will be removed on commit.</p>
            )}
            <p className="rf-label rf-edit__hint">
              Only this {k.name} opens with it. The archive access code does not.
            </p>

            <label className="rf-field">
              <span className="rf-label rf-field__label">(Hint — optional)</span>
              <input
                className="rf-field__input"
                type="text"
                value={form.hint}
                onChange={set('hint')}
                placeholder="Shown above the passphrase box"
              />
            </label>
          </fieldset>
        </aside>

        {/* ── 오른쪽: 쓰기 ── */}
        <div className="rf-edit__main">
          <fieldset className="rf-edit__group">
            <legend className="rf-label rf-field__label">(Kind)</legend>
            <div className="rf-seg" role="radiogroup" aria-label="Kind">
              {Object.entries(KINDS).map(([id, v]) => (
                <button
                  key={id}
                  type="button"
                  role="radio"
                  aria-checked={form.kind === id}
                  className={`rf-seg__opt${form.kind === id ? ' is-on' : ''}`}
                  onClick={() => patch({ kind: id })}
                >
                  {v.label} · {v.name}
                </button>
              ))}
            </div>
            <p className="rf-label rf-edit__hint">
              {form.kind === 'note'
                ? 'Opens as its own reading page.'
                : 'Unfolds in place under the entry.'}
            </p>
          </fieldset>

          <label className="rf-field">
            <span className="rf-label rf-field__label">
              ({form.kind === 'note' ? 'Title' : 'Title — optional, blank = MEMO 01'})
            </span>
            <input
              className="rf-field__input rf-edit__title"
              type="text"
              value={form.title}
              onChange={set('title')}
              placeholder={form.kind === 'note' ? 'Untitled' : '—'}
            />
          </label>

          <label className="rf-aed__check">
            <input
              type="checkbox"
              checked={form.title_hidden}
              onChange={(e) => patch({ title_hidden: e.target.checked })}
            />
            <span className="rf-label">Hide title in the list — visitors see [CLASSIFIED]</span>
          </label>

          <fieldset className="rf-edit__group">
            <legend className="rf-label rf-field__label">(Subjects)</legend>
            <div className="rf-chips">
              {SUBJECTS.map((s) => {
                const on = form.subjects.includes(s.id)
                return (
                  <button
                    key={s.id}
                    type="button"
                    className={`rf-chip rf-chip--${s.id}${on ? ' is-on' : ''}`}
                    aria-pressed={on}
                    onClick={() =>
                      patch({
                        subjects: on
                          ? form.subjects.filter((x) => x !== s.id)
                          : SUBJECTS.map((x) => x.id).filter((x) => x === s.id || form.subjects.includes(x)),
                      })
                    }
                  >
                    <i aria-hidden="true" />({s.code}) {s.label}
                  </button>
                )
              })}
            </div>
          </fieldset>

          {/* 본문: 도구줄 + 쓰기/미리보기 */}
          <div className="rf-field rf-aed__bodyfield">
            <div className="rf-aed__bodyhead">
              <span className="rf-label rf-field__label">(Body — HTML)</span>
              <div className="rf-seg rf-aed__views" role="radiogroup" aria-label="View">
                {[
                  ['write', 'Write'],
                  ['split', 'Split'],
                  ['preview', 'Preview'],
                ].map(([v, label]) => (
                  <button
                    key={v}
                    type="button"
                    role="radio"
                    aria-checked={view === v}
                    className={`rf-seg__opt${view === v ? ' is-on' : ''}`}
                    onClick={() => setView(v)}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="rf-aed__tools" role="toolbar" aria-label="Formatting">
              {TOOLS.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  className={`rf-aed__tool rf-aed__tool--${t.id}`}
                  title={t.title}
                  aria-label={t.title}
                  onClick={() => onTool(t)}
                >
                  {t.label}
                </button>
              ))}
              <button
                type="button"
                className="rf-aed__tool rf-aed__tool--img"
                onClick={() => fileRef.current?.click()}
                disabled={!!upload}
              >
                {upload ? `Uploading ${pad2(upload.done + 1)} / ${pad2(upload.total)}` : '+ Image'}
              </button>
              <input
                ref={fileRef}
                type="file"
                accept="image/jpeg,image/png,image/webp,image/gif"
                multiple
                hidden
                onChange={(e) => onFiles(e.target.files)}
              />
            </div>

            <div className="rf-aed__embed">
              <input
                className="rf-field__input"
                type="url"
                inputMode="url"
                spellCheck="false"
                value={embed}
                onChange={(e) => setEmbed(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault()
                    onEmbed()
                  }
                }}
                placeholder="Paste a YouTube · Vimeo · SoundCloud · Spotify link"
                aria-label="Media link to embed"
              />
              <button type="button" className="rf-label rf-field__toggle" onClick={onEmbed} disabled={!embed.trim()}>
                Embed ↵
              </button>
            </div>

            <div className={`rf-aed__panes is-${view}`}>
              {view !== 'preview' && (
                <textarea
                  ref={bodyRef}
                  className="rf-edit__body rf-aed__src rf-mono"
                  value={form.body}
                  onChange={set('body')}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    if (!e.dataTransfer.files.length) return
                    e.preventDefault()
                    onFiles(e.dataTransfer.files)
                  }}
                  onPaste={(e) => {
                    const files = [...(e.clipboardData?.files ?? [])].filter((f) => f.type.startsWith('image/'))
                    if (!files.length) return
                    e.preventDefault()
                    onFiles(files)
                  }}
                  spellCheck="false"
                  placeholder={'<p>Begin record.</p>\n\nPlain text works too — blank line = new paragraph.'}
                />
              )}
              {view !== 'write' && (
                <div className="rf-aed__preview" aria-label="Preview">
                  <p className="rf-label rf-aed__prevlabel">(Preview — as visitors see it)</p>
                  {form.kind === 'note' && <h2 className="rf-aed__prevtitle">{form.title || '(Untitled)'}</h2>}
                  {preview ? (
                    <div className="rf-html rf-aed__prevbody" dangerouslySetInnerHTML={{ __html: preview }} />
                  ) : (
                    <p className="rf-label">—</p>
                  )}
                </div>
              )}
            </div>
            <span className="rf-label rf-mono rf-edit__count">
              {chars.toLocaleString()} chars · drop or paste images into the box
            </span>
          </div>

          <div className="rf-edit__actions">
            <button
              type="submit"
              className={`rf-btn${saving ? ' is-busy' : ''}`}
              disabled={saving || !!upload || owner === false}
            >
              <span>{saving ? 'Committing…' : isNew ? `Commit ${k.label.toLowerCase()}` : 'Commit revision'}</span>
              <span aria-hidden="true">→</span>
              <i className="rf-btn__progress" aria-hidden="true" />
            </button>
            <button
              type="button"
              className={`rf-btn rf-btn--ghost${discard ? ' is-warn' : ''}`}
              onClick={onCancel}
              disabled={saving}
            >
              <span>{discard ? 'Discard?' : 'Close'}</span>
              <span aria-hidden="true">×</span>
            </button>
          </div>

          <p
            className={`rf-label rf-admin__msg${status === 'error' || owner === false ? ' is-alert' : ''}`}
            role="status"
            aria-live="polite"
          >
            {owner === false
              ? 'This account is not the registered operator. Write access denied.'
              : message || 'Cmd / Ctrl + S to commit.'}
          </p>
        </div>
      </form>
    </main>
  )
}
