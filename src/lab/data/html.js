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

/* HTML과 줄글이 섞여 있어도: 빈 줄로 나뉜 덩어리 중 블록 태그가 없는 것은 문단으로 */
const BLOCK = /<(p|h[2-4]|figure|iframe|blockquote|ul|ol|li|hr|div|table|pre|img)\b/i
function mixedToHtml(text) {
  if (/<pre\b/i.test(text)) return text
  return text
    .split(/\n{2,}/)
    .map((c) => c.trim())
    .filter(Boolean)
    .map((c) => {
      if (BLOCK.test(c)) return c
      if (/^(-{3,}|\*{3,})$/.test(c)) return '<hr>'
      return `<p>${c.replace(/\n/g, '<br>')}</p>`
    })
    .join('\n')
}

export function sanitizeHtml(input = '') {
  const src = /<[a-z][\s\S]*>/i.test(input) ? mixedToHtml(input) : plainToHtml(input)
  const doc = new DOMParser().parseFromString(`<body>${src}</body>`, 'text/html')
  clean(doc.body, doc)
  return doc.body.innerHTML
}

/* 글자 수·읽는 시간 (태그 빼고) */
export function htmlText(input = '') {
  const doc = new DOMParser().parseFromString(`<body>${input}</body>`, 'text/html')
  return (doc.body.textContent ?? '').replace(/\s+/g, ' ').trim()
}

/* 영상·음악 주소(또는 iframe 코드) → 허용된 iframe 코드. 못 읽으면 null (STEP 7-D) */
export function embedFromUrl(raw = '') {
  let t = raw.trim()
  const fromCode = t.match(/<iframe[^>]*\ssrc=["']([^"']+)["']/i)
  if (fromCode) t = fromCode[1]
  let url
  try {
    url = new URL(t)
  } catch {
    return null
  }
  const host = url.hostname.replace(/^www\.|^m\./, '')
  let src = null
  let title = 'Embedded media'

  if (host === 'youtu.be' || host.endsWith('youtube.com') || host.endsWith('youtube-nocookie.com')) {
    const id =
      host === 'youtu.be'
        ? url.pathname.slice(1)
        : url.searchParams.get('v') ?? url.pathname.match(/\/(?:embed|shorts|live)\/([\w-]+)/)?.[1]
    if (id && /^[\w-]{6,}$/.test(id)) {
      const start = Number.parseInt(url.searchParams.get('t') ?? url.searchParams.get('start') ?? '', 10)
      src = `https://www.youtube-nocookie.com/embed/${id}${start > 0 ? `?start=${start}` : ''}`
      title = 'YouTube video'
    }
  } else if (host === 'vimeo.com' || host === 'player.vimeo.com') {
    const id = url.pathname.match(/(\d{5,})/)?.[1]
    if (id) {
      src = `https://player.vimeo.com/video/${id}`
      title = 'Vimeo video'
    }
  } else if (host === 'open.spotify.com') {
    const m = url.pathname.match(/^\/(?:embed\/)?(?:intl-[\w-]+\/)?(track|album|playlist|episode|show|artist)\/(\w+)/)
    if (m) {
      src = `https://open.spotify.com/embed/${m[1]}/${m[2]}`
      title = 'Spotify player'
    }
  } else if (host === 'w.soundcloud.com') {
    src = url.href
    title = 'SoundCloud player'
  } else if (host === 'soundcloud.com' || host === 'on.soundcloud.com') {
    src = `https://w.soundcloud.com/player/?url=${encodeURIComponent(url.origin + url.pathname)}&visual=false`
    title = 'SoundCloud player'
  }

  if (!src || !embedAllowed(src)) return null
  return `<iframe src="${src}" title="${title}"></iframe>`
}

/* 본문에 쓰인 저장소 이미지 경로 (저장할 때 images 칸을 본문에서 다시 만듦) */
export function storagePathsIn(html = '') {
  const out = new Set()
  for (const m of html.matchAll(/<img[^>]*\ssrc=["']((?:logs|visual|chronicles)\/[\w./-]+)["']/gi)) out.add(m[1])
  return [...out]
}
