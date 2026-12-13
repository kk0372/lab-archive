/* ==========================================================
   RF-01 / 첨부 본문(HTML) 안전하게 보여주기 — 리디자인 STEP 7-C
   - 허용한 태그·속성만 남기고 나머지는 버림 (script, style, on* 이벤트 등)
   - iframe은 허용한 사이트만: YouTube · Vimeo · SoundCloud · Spotify
   - img src가 저장소 경로('logs/xxx.webp')면 공개 주소로 바꿈
   ========================================================== */
import { imageUrl } from './api.js'
import '../styles/html.css'

export const EMBED_HOSTS = [
  { name: 'YouTube', re: /^https:\/\/(www\.)?youtube(-nocookie)?\.com\/embed\/[\w-]+/ },
  { name: 'Vimeo', re: /^https:\/\/player\.vimeo\.com\/video\/\d+/ },
  { name: 'SoundCloud', re: /^https:\/\/w\.soundcloud\.com\/player\/\?/ },
  { name: 'Spotify', re: /^https:\/\/open\.spotify\.com\/embed\// },
]
export const embedAllowed = (src) => EMBED_HOSTS.some((h) => h.re.test(src ?? ''))

const TAGS = new Set([
  'p', 'br', 'hr', 'h2', 'h3', 'h4', 'strong', 'b', 'em', 'i', 'u', 's', 'del', 'mark',
  'small', 'sub', 'sup', 'blockquote', 'ul', 'ol', 'li', 'a', 'img', 'figure', 'figcaption',
  'code', 'pre', 'span', 'div', 'table', 'thead', 'tbody', 'tr', 'th', 'td', 'iframe',
])
/* 태그는 버리고 내용(글자)만 남길 것 — 이것 말고 모르는 태그는 통째로 버림 */
const UNWRAP = new Set(['font', 'center', 'section', 'article', 'header', 'footer', 'main', 'label'])

const ATTRS = {
  a: ['href', 'title'],
  img: ['src', 'alt', 'width', 'height'],
  iframe: ['src', 'title', 'width', 'height'],
  td: ['colspan', 'rowspan'],
  th: ['colspan', 'rowspan'],
  ol: ['start'],
}

const safeHref = (v) => /^(https?:|mailto:|#|\/(?!\/))/i.test(v.trim())

function imgSrc(v) {
  const t = v.trim()
  if (/^https:\/\//i.test(t)) return t
  if (/^(logs|visual|chronicles|subjects)\/[\w./-]+$/.test(t)) return imageUrl(t)
  return null
}

function clean(node, doc) {
  for (const child of [...node.childNodes]) {
    if (child.nodeType === 3) continue // 글자
    if (child.nodeType !== 1) {
      child.remove() // 주석 등
      continue
    }
    const tag = child.tagName.toLowerCase()

    if (!TAGS.has(tag)) {
      if (UNWRAP.has(tag)) {
        clean(child, doc)
        child.replaceWith(...child.childNodes)
      } else child.remove()
      continue
    }

    // 속성 정리
    const keep = ATTRS[tag] ?? []
    for (const a of [...child.attributes]) {
      if (!keep.includes(a.name.toLowerCase())) child.removeAttribute(a.name)
    }

    if (tag === 'a') {
      const href = child.getAttribute('href')
      if (!href || !safeHref(href)) child.removeAttribute('href')
      else if (/^https?:/i.test(href)) {
        child.setAttribute('target', '_blank')
        child.setAttribute('rel', 'noopener noreferrer')
      }
    }

    if (tag === 'img') {
      const src = imgSrc(child.getAttribute('src') ?? '')
      if (!src) {
        child.remove()
        continue
      }
      child.setAttribute('src', src)
      child.setAttribute('loading', 'lazy')
      child.setAttribute('decoding', 'async')
    }

    if (tag === 'iframe') {
      const src = child.getAttribute('src') ?? ''
      if (!embedAllowed(src)) {
        // 허용 안 된 사이트: 자리에 표시만 남김
        const note = doc.createElement('p')
        note.className = 'rf-embed__blocked'
        note.textContent = '[Embedded content removed — source not on the allowed list]'
        child.replaceWith(note)
        continue
      }
      child.setAttribute('loading', 'lazy')
      child.setAttribute('referrerpolicy', 'strict-origin-when-cross-origin')
      child.setAttribute('allow', 'autoplay; encrypted-media; fullscreen; picture-in-picture; clipboard-write')
      child.setAttribute('allowfullscreen', '')
      child.setAttribute(
        'sandbox',
        'allow-scripts allow-same-origin allow-presentation allow-popups allow-popups-to-escape-sandbox',
      )
      child.textContent = ''
      // 반응형 틀로 감쌈 (음악 플레이어는 낮은 틀)
      const wrap = doc.createElement('div')
      const audio = /soundcloud|spotify/.test(src)
      wrap.className = `rf-embed${audio ? ' rf-embed--audio' : ''}`
      child.replaceWith(wrap)
      wrap.append(child)
      continue
    }

    clean(child, doc)
  }
}

/* 줄글(태그 없음)로 쓴 글도 문단으로 보이게 */
function plainToHtml(text) {
  const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  return text
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => (/^(-{3,}|\*{3,})$/.test(p) ? '<hr>' : `<p>${esc(p).replace(/\n/g, '<br>')}</p>`))
    .join('')
}

export function sanitizeHtml(input = '') {
  const src = /<[a-z][\s\S]*>/i.test(input) ? input : plainToHtml(input)
  const doc = new DOMParser().parseFromString(`<body>${src}</body>`, 'text/html')
  clean(doc.body, doc)
  return doc.body.innerHTML
}

/* 글자 수·읽는 시간 (태그 빼고) */
export function htmlText(input = '') {
  const doc = new DOMParser().parseFromString(`<body>${input}</body>`, 'text/html')
  return (doc.body.textContent ?? '').replace(/\s+/g, ' ').trim()
}
