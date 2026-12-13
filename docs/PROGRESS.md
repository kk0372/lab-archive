# RAINFROG_01 — 진행 기록 (PROGRESS)
> 새 대화를 시작할 때: **캐릭터 info + 이 파일 + 고칠 파일의 현재 전체 내용**을 같이 붙여넣기.
---
## ⚠️ 0. 가장 중요한 규칙: 대화 기록보다 실제 파일이 최신
아래 파일은 대화 기록에 **diff(일부 변경)만 남아 있음.** 고치기 전에 반드시 **현재 파일 전체를 먼저 붙여줄 것.**
그렇지 않고 "전체 교체" 코드를 받으면 3-B·3-C 작업이 덮어씌워짐.
- `src/lab/components/ImageField.jsx` (3-B 순서 버튼 + 3-C 자동 축소 포함)
- `src/lab/pages/editor.css` (3-B·3-C 스타일 포함)
- `src/lab/pages/AdminEditor.jsx` (3-C의 "처리 중이면 저장 막기" 포함)
일반 원칙: 앞으로도 **"전체 교체" 전에 그 파일의 현재 내용을 확인**하고 진행.
---
## 1. 기본 정보
| 항목 | 내용 |
|---|---|
| 스택 | Vite + React, **JavaScript(.jsx)**, VS Code에서 직접 수정 |
| 저장소 | GitHub private `lab-archive` |
| 배포 | Vercel (`lab-archive.vercel.app`), `git push` 하면 자동 재배포. `vercel.json`에 SPA rewrite 있음 |
| Supabase 연결 | `src/supabase.js` (URL·anon 키 직접 입력 방식). `src/lab/data/api.js`가 이 파일을 불러옴 |
| Storage | 버킷 `images`, **Public**, 파일당 50MB, MIME 제한 없음 |
| 라이브러리 | `gsap`(아직 미사용), `three`, `react-router-dom` |
| 옛 사이트 | `App.jsx`, `index.css`(Tailwind) 등은 더 이상 안 불러옴. PHASE 3에서 삭제 예정. **`src/supabase.js`는 지우지 않음** |
| 라이브러리 | `lenis` 추가 (PC 전용 부드러운 스크롤) |
## 2. 작업 방식
1. 한 단계에 파일 1~3개(많으면 단계를 나눔).
2. 수정은 가능하면 **파일 전체**를 줌. 단, 0번 규칙 우선.
3. 단계마다 "✅ 확인할 것" 표 → 사용자 확인 후 다음 단계.
4. 위험한 작업은 뒤로. 컴포넌트는 `disposed` 패턴(아래 7번) 기본 적용.
## 3. 디자인 결정
| 항목 | 값 |
|---|---|
| 이름 | `RAINFROG_01` / 라벨 `RF-01` / `Observation Archive · 2 Subjects · 1 Anomaly` |
| 색 | ink `#1F4D3F`(예온) · evie-rgb `140,214,176` / evie `#CFE3D4`(이비) · paper `#EEF1EE` · platinum `#EDE6D6` · alert `#B4483C`(이상값에만) |
| 글꼴 | 타이틀 Archivo **폭 72% / 굵기 500**, 한글 Pretendard, 숫자·라벨 JetBrains Mono |
| 배경 입자 | `--noise-opacity: 0.07` |
| 커서 빛 | `--glow-alpha: 0.2` (사용자 조정값) |
| 목록 글씨 | 18~24px, 굵기 500 (메뉴 제목은 22~36px) |
| z-index | 메뉴 7950 · 메뉴바 7990 · HUD 8000 · 인트로 8500 · 페이지 전환 8600 · 빛 9000 · 커서 9500 |
| 인트로 | `PACE = 1.3`, `HOLD = 350`. 세션당 1회. 테스트 주소 `/?intro`, `/?intro=hold`, `=tilt`, `=frog` |
| 액체(LiquidFrame CONFIG) | blobSize 0.30 / shrink 0.03 / merge 0.38 / range 0.45,0.55 / rim 0.25 / edge 0.14 / spec 0.55 / refract 18 / zoom 0.94 / dropSize 0.085 |
## 4. 파일 지도
```
vercel.json                     SPA rewrite
src/main.jsx                    BrowserRouter → AppRoutes
src/supabase.js                 Supabase 연결 (기존 파일)
src/lab/
├─ AppRoutes.jsx                라우트 정의 (Placeholder 임시 페이지 포함)
├─ Layout.jsx / layout.css      공통 틀: HUD·커서·메뉴 유지, 페이지 전환 막, PAGES 목록, TLink, useGo
├─ LabPreview.jsx               메인(/): Intro + 빈 관찰 화면 자리 (접시·패널은 Layout의 ObsShell)
├─ styles/tokens.css            디자인 토큰
├─ styles/global.css            리셋·노이즈·공용 클래스(rf-label, rf-spec 등), scrollbar-gutter
├─ components/
│  ├─ Cursor.jsx / cursor.css   점·원 커서 + 이비의 빛
│  ├─ HudFrame.jsx / hud.css    프레임·눈금자·상태값·아래 흐림 띠, OBS 번호
│  ├─ ObsShell.jsx              관찰 화면 + 패널 + 상태 칩 (관리 화면 빼고 모든 페이지)
│  ├─ DishLiquid.jsx            WebGL 접시 액체(둥근 벽·격자 굴절·이비 방울·커서 반응·hover 판정)
│  ├─ ObsPanel.jsx / observation.css  유리 패널 (폰: 아래 시트)
│  ├─ StatusChip.jsx            hover 상태 칩 (data/status.js)
│  ├─ Intro.jsx / intro.css     인트로
│  ├─ Menu.jsx / menu.css       위쪽 바 + 전체화면 INDEX (관찰 틀에서는 INDEX 버튼 숨김, 관리 화면용)
│  └─ ImageField.jsx            이미지 칸 (넣기·빼기·순서·대표·자동 축소)  ⚠️ 0번 규칙
├─ data/
│  ├─ api.js                    DB/Storage 공용 함수 (아래 6번)
│  ├─ auth.js                   useAuth, signIn, signOut, maskEmail
│  └─ resize.js                 이미지 축소 (긴 변 3000px, WebP 0.9)
└─ pages/
   ├─ Admin.jsx                 /admin 로그인 ↔ 콘솔
   ├─ AdminList.jsx             /admin/:section 목록·삭제
   ├─ AdminEditor.jsx           /admin/:section/new, /admin/:section/:id  ⚠️ 0번 규칙
   ├─ admin.css
   └─ editor.css                ⚠️ 0번 규칙
`components/Lens.jsx` + `lens.css` (SUBJECT 02 렌즈, `.rf-sub__layers` 마스크 방식) 추가
`smooth.js` / `smooth.css`(Lenis 설정, `getLenis()`)
`components/useSideDrift.js`(SUBJECT 왼쪽 칸 천천히 내려오기) 추가
```
## 5. 주소
| 주소 | 상태 |
|---|---|
| `/` | ✅ 메인 |
| `/subject/01`, `/subject/02`, `/interaction` | 임시(Placeholder) |
| `/chronicles`, `/visual`, `/logs` | 임시(Placeholder) |
| `/admin`, `/admin/:section`, `/admin/:section/new`, `/admin/:section/:id` | ✅ 완성 |
| 그 외 | `NO RECORD` |
## 6. DB (Supabase) — git에 없음, `supabase/schema.sql` 참고
- `public.is_owner()` : 내 UID인지 확인 (UID는 이 함수 안에만 있음)
- `public.posts`
  - `id, section('visual'|'chronicles'|'logs'), title, body, images text[](맨 앞 = 대표, 저장소 경로 'visual/xxx.webp'), subjects text[]('yeon','evie'), artist, artist_url, drawn_on date, observed_at timestamptz, access('public'|'classified'), created_at, updated_at(트리거 자동)`
  - 정책: 읽기 = 공개글은 누구나 / classified는 owner만. 쓰기·수정·삭제 = owner만
- `storage.objects`(bucket `images`): 읽기 누구나, 올리기·교체·삭제 owner만
- `private.access_code` : 열람 코드 해시 (API 접근 불가)
- `public.post_stubs()` : 번호·구역·등급·날짜만 (목록·개수용)
- `public.unlock_classified(code)` : 코드 맞으면 classified 글 반환, 틀리면 0.8초 후 `ACCESS DENIED`
- 회원가입: **꺼짐**
- 열람 코드 바꾸기: `schema.sql` 맨 아래 "열람 코드" SQL 다시 실행
api.js 주요 함수: `fetchStubs, fetchPosts, fetchSection, fetchPost, unlockClassified, savedCode, useCounts, countLabel, notifyPostsChanged, deletePost, savePost, commitPost, uploadImage, removeImages, checkImageFile, imageUrl, coverPath, dayNumber, dayLabel, DAY_ONE, setFlash/readFlash, MAX_IMAGES(20), MAX_BYTES(50MB)`
- `fetchSubjectPhoto, unlockRedactions`
- `setSubjectPhoto, removeSubjectPhoto` 추가. Storage에 `subjects/` 폴더 = 프로필 사진
## 7. 고친 함정 (다시 만들지 말 것)
| 문제 | 해결 |
|---|---|
| 개발 모드에서 WebGL 멈춤 (`uniform3f` 오류) | effect 안 `let disposed`, cleanup에서 `disposed = true`, 예약 콜백은 `if (disposed) return` |
| `texImage3D: FLIP_Y` 경고 | cleanup에서 `gl.pixelStorei(UNPACK_FLIP_Y/PREMULTIPLY_ALPHA, false)` 후 dispose |
| 폰에서 화면 전체 축소 | `.rf-hero { grid-template-columns: minmax(0,1fr); overflow-x: clip }`, `.rf-hero > * { min-width: 0 }`, 글꼴 `loadingdone` 때 다시 fit |
| 메뉴 열 때 화면 꿈틀 | `html { scrollbar-gutter: stable }` |
| 아이폰 사파리 분홍 줄 | FocusText `maxBlurMobile: 0` + blur 0이면 filter `none` |
| 폰에서 EDIT 안 보임 | `.rf-admin__pending { display:none }` 규칙 삭제 |
| `api.js` 연결 실패 | import 경로는 `../../supabase.js`, export 이름 자동 탐색 |
| ◌ 줄만 값 시작선이 어긋남 | 라벨 칸 폭을 %에서 고정값으로 |
| Lenis 사용 시 페이지 이동에서는 getLenis()?.scrollTo(0, { immediate: true }) 필요 | 메뉴·입력칸·스크롤 가능한 왼쪽 칸은 prevent 처리 |
## 8. 제품 결정
- DAY 001 = **이비 귀국일**(= 공항 마중 = 보호 시작). DAY 001 = **2024-10-23 (수, 상강)**. api.js에 설정 완료. 기록은 서사 시간으로 관찰 시각을 직접 입력. 귀국 전 시각은 `PRE-OBS.`
- CLASSIFIED: (b) 비밀번호 열람. 목록에는 제목 숨김, `[CLASSIFIED] RF-01-C/0012` + 날짜만. 열람 코드 설정은 SQL로 완료(별도 UI 없음)
- 프로필(SUBJECT 01·02)·INTERACTION 타임라인: **코드 파일**에 작성
- 이미지: 축소 (b) 긴 변 3000px, WebP 0.9 (GIF는 원본, 커지면 원본). 글당 최대 20장. 순서는 버튼(`←` `→` 대표 지정). 업로드는 COMMIT 때만, 실패 시 롤백
- VISUAL DATA는 이미지 최소 1장 필수
- 옛 사이트: 삭제 예정
- 메뉴 6개 확정: SUBJECT 01 / SUBJECT 02 / INTERACTION / CHRONICLES / VISUAL DATA / RESEARCH LOGS
- CHRONICLES 본문 = Noto Serif KR(명조), 고딕 전환 가능. 장면 전환은 빈 줄 + '***'
- SUBJECT 02: 예온이의 관찰 기록. ~~취소선~~ 정정 5곳, 렌즈 문장 10개(예온이의 진짜 생각, 코드 파일에 있음, 잠그지 않음, 줄 끝 ◌ 표시), 열리는 줄 1개(s02-05-rain)
## 9. 알려진 한계
- 저장 안 한 상태에서 위쪽 INDEX 메뉴로 이동하면 경고 없음 (탭 닫기·새로고침·취소·←는 막음)
- CLASSIFIED 글의 이미지 파일은 정확한 주소를 알면 열림 (이름이 무작위라 추측 불가)
- Supabase 무료 플랜: 약 1주 미사용 시 일시정지 → 대시보드에서 Restore
- 갤러리 카드·썸네일도 3000px 이미지를 불러옴. 많아지면 업로드 때 작은 썸네일을 따로 만드는 방식으로 개선 (ImageField.jsx 수정 필요 → 현재 파일 먼저 받기)
## 10. 진행 상황
- ✅ 1단계: 메인 히어로 (STEP 0~7), 보안 정책, Vercel 배포
- ✅ PHASE 0: 0-A 주소 · 0-B 레이아웃·전환 · 0-C 메뉴 · 0-D DB
- ✅ PHASE 1: 1-A 로그인 · 1-B-1 목록·삭제 · 1-B-2 글쓰기·수정 · 1-B-3-A 업로드 · 1-B-3-B 순서 버튼 · 1-B-3-C 자동 축소
- ⏭ 1-B-3-D 끌어서 순서 바꾸기: **선택, 보류(건너뜀)**
- ✅ PHASE 2-1 VISUAL DATA: 2-1-A 목록(/visual, 3:4 카드, ?s= 필터, 잠긴 카드) · 2-1-B 크게 보기(/visual/:id, 원본 비율, 넘기기, 열람 코드)
- ✅ PHASE 2-2 RESEARCH LOGS (/logs, 날짜별 묶음·빈 날 표시·PRE-OBS.·잠긴 기록 제자리 표시·인라인 열람)
- ✅ PHASE 2-3 CHRONICLES (목록·읽기 화면·명조/고딕·크기·진행선·이어 읽기·잠긴 글)
- ✅ 2-4-B SUBJECT 01 화면 (/subject/01, 인라인 검은 줄, R-01~04 열람·걷힘 연출, 06 마지막 줄 지연 표시)
- ✅ 2-4-C 프로필 사진 업로드 (콘솔 SUBJECT PHOTOGRAPHS, 교체 시 이전 파일 삭제)
- ✅ 2-5-A SUBJECT 02 데이터·화면 (렌즈 제외)
- ✅ 2-5-B 렌즈 (PC 마우스 / 폰 길게 누르기, 발견 개수 ANOMALIES)
- ✅ SUBJECT 보정 (부드러운 스크롤, 왼쪽 칸 drift)`. 이제 **SUBJECT 01·02 완료**
- ⬜ PHASE 2 남은 것: 2-6 INTERACTION → 2-7 이스터에그
  - **2-7 메모 (상태값 이스터에그, 2026-12-12 결정)**
    - 기본 상태: 액체에 마우스를 올리면 칩 + 패널 줄에 `(S-01) : STABLE` / `(S-02) : ANOMALY`
    - DEVIATION 깜빡임: 이비 방울이 예온 액체에 가까워지면 S-01이 아주 잠깐 `DEVIATION`으로 바뀌었다가 `STABLE`로 돌아옴 (감정을 '측정 오차'로 덮는 설정)
    - FROG: 아주 드물게(예: 2%) S-02가 `(S-02) : FROG (분류 보류)`, 아랫줄 `재측정 필요`로 바뀜. 인트로의 개구리 실루엣(`/?intro=frog`)과 같은 모티프
    - ⚠️ 리디자인 때 준비할 것: 상태 문구를 컴포넌트에 직접 쓰지 말고 **작은 상태 표(데이터) 하나**에서 읽게 만들 것. 그래야 2-7에서는 표에 드문 경우만 추가하면 됨
    - 디자인 참고: Figma `RAINFROG_01 — Redesign` 파일의 `v2 State — Hover S-01` 프레임
- 🔄 **리디자인 (branch `redesign`, 2026-12-12 시작)**: 관찰 화면(전체) + 오른쪽 유리 패널. 제미니 작업은 `git stash`의 `gemini-redesign`에 보관
  - 단계: ✅ STEP 1 뼈대(`ObsPanel.jsx`, `observation.css`) · ✅ STEP 2 HUD 재배치(`html.rf-shell`, REC·×40·축척·DAY) · ✅ STEP 3 접시 액체 (3-A 둥근 벽·바닥 격자 `DishLiquid.jsx` · 3-B 낮은 액체 질감·느린 속도·접시 크기에 맞는 격자) · ✅ STEP 4 hover 상태값 (상태 표 `data/status.js`, 칩 `StatusChip.jsx`, 판정은 `DishLiquid.jsx`의 liquidAt) · 🔄 STEP 5 모든 페이지 틀 (✅ 5-A 공통 틀 `ObsShell.jsx`를 Layout으로, 관리 화면 제외 · ✅ 5-B 페이지가 패널 뺀 폭 기준으로 배치 (`@container rf-page`, 글자 크기 `cqi`) · ✅ 5-C 초점 흐림 전환 (`html.rf-focus-cover/reveal`, layout.css. 관리 화면이 끼면 예전 막 덮기) · ✅ 5-D Visual 정리: 회녹색 덮개(`--specimen-tint`, 폰은 화면 가운데 카드만 색) · 목록용 작은 그림 `thumb/<원본 경로>.webp` (올릴 때 자동, 기존 그림은 관리 화면 Visual 목록의 `Rebuild thumbnails` 버튼. 없으면 원본으로 대신 보임)) · ✅ STEP 6 폰·정리 (✅ 6-A 낮은 창: 이름·상태값 칸은 고정, 샘플 목록만 줄어들고 그래도 모자라면 목록 안에서 스크롤 · ✅ 6-B 폰 시트 패널 (≤820px: 패널이 아래 시트, 접힘=이름 줄·펼침=목차+상태값, 모든 페이지. 위쪽 Index 버튼은 관찰 틀에서 숨김. HUD 아래 상태값은 시트 위로 올림) · ✅ 6-C 인트로 (네모 용기 → 진짜 접시 자리·크기의 둥근 접시, 테두리는 12시부터 한 바퀴. 걷힐 때: 글자·숫자는 가까운 모서리로 밀려나며 사라지고, 배경이 걷힌 뒤 접시는 제자리에서 천천히 흐려지며 진짜 접시로 이어짐. 패널은 옆/아래에서 들어옴. 그동안 아래 메인 화면은 흐렸다가 초점이 맞음(`html.rf-intro-focus`). 인트로 중에는 액체 상태 판정 안 함. PACE 1, 그리드 약 0.75초, 방울 착지 1720ms = 100% (시간을 옮길 때는 Intro.jsx `T`·`STATUS`와 intro.css를 함께, Intro.jsx 주석 참고)) · ✅ 6-D 안 쓰는 파일 정리: 옛 히어로(HeroTitle·LiquidFrame·ArchiveIntro·FocusText와 css), 옛 사이트 App.jsx·App.css·index.css 삭제. `lucide-react`는 2026-12-14 정리 때 제거) · ✅ STEP 7 Research logs 통합 · ⬜ 나중: 학회 홈페이지
    - STEP 7 ✅ Research logs 통합 (2026-12-13 결정. 세부 1~15번도 모두 추천안으로 확정)
      - 세부: 첨부는 기록 한 줄 단위·여러 개 / 글 로그=읽기 화면, 메모=기록 아래 펼침, 메모 제목 없으면 MEMO 01 / 잠금은 첨부마다, 한 번 열면 탭 닫기 전까지 기억, 주인은 비번 없이 / 제목 숨긴 첨부는 [CLASSIFIED] 버튼 / iframe: YouTube·Vimeo·SoundCloud·Spotify / 글쓰기 임시 저장 / Logs는 오래된 것 위, DAY 001에서 시작, DAY·날짜 검색만 / Chronicles 글은 같은 날 기록에 자동으로 붙임(없으면 날짜만 있는 기록), 옮기기 전에 목록 확인 / Chronicles 칸은 `↗ 준비 중` / 읽기 화면 기능(글꼴·크기·읽은 위치·진행선) 유지
      - ✅ 7-A DB (2026-12-13 실행·검증 완료): `supabase/step7-attachments.sql` (attachments 표 + private.attachment_lock + attachment_stubs/open_attachment/set_attachment_lock), 코드 `data/attachments.js`
      - ✅ 7-B Logs 화면: 처음 열면 DAY 001 위치(필터·순서 바꿔도 다시 맞춤), 오른쪽 고정 버튼 `⌕ Find`(또는 `/` 키)로 펼치는 `Locate` 찾기 창(Esc·바깥 누르면 닫힘. DAY 412 · 412 · 2025.03.01 · 25.3.1, 그날 없으면 가장 가까운 날 + 강조), 이동 버튼 Find / ↑Top / D001 / ↓End (body 포털, 폰은 시트 위). Lenis로 이동 전에 `lenis.resize()` 필수(안 하면 페이지 길이를 짧게 알고 있어서 안 내려감)
      - ✅ 7-C 첨부 보기: 기록 아래 첨부 칩(글 로그 먼저, `Log 01`·`Memo 01`, 제목 숨김=검은 줄 [Classified], Locked 표시) / 메모는 기록 아래 펼침(잠긴 메모는 힌트+비밀번호) / 글 로그는 `/logs/note/:id` (`LogNote.jsx`, `Reader`(지금 `pages/Reader.jsx`)를 html 모드로 재사용, 읽은 위치 키 `n<id>`) / 돌아가면 `/logs?at=<기록 id>`로 그 기록에 맞춤 / 필터 Any·Logs·Memos(`?k=note|memo`) / 본문 HTML은 `data/html.js`의 `sanitizeHtml`로 거름(iframe은 YouTube·Vimeo·SoundCloud·Spotify만, 그 외 자리 표시), 스타일 `styles/html.css`(`.rf-html`, `.rf-embed`)
      - ✅ 7-D 관리 글쓰기: 기록 편집 화면 아래 첨부 목록(`components/AttachmentsAdmin.jsx`: + Log/+ Memo, ↑↓ 순서, Edit, 두 번 눌러 Delete) / 첨부 편집 `/admin/logs/:id/attach/:aid|new?kind=` (`pages/AttachEditor.jsx`): 종류, 제목, 제목 숨김, 등장인물, HTML 본문(서식 버튼·+Image 업로드/끌어놓기/붙여넣기·영상 주소 Embed·Write/Split/Preview), 잠금(Keep/Change/Unlock·힌트), 임시 저장(localStorage `rf-attach-draft:*`, Restore/Discard), Cmd+S. images 칸은 저장할 때 본문의 `<img src="logs/…">`로 다시 만듦 → 본문에서 지운 이미지는 저장소에서도 지움, 저장 안 하고 닫으면 이번에 올린 이미지 지움. 섞어 쓴 HTML은 빈 줄로 나뉜 줄글 덩어리를 문단으로(`mixedToHtml`)
      - ✅ 7-E Chronicles 정리 (2026-12-13): 글은 #36 'Hello' 하나뿐이라 그 날짜(2026.12.13)로 빈 기록 #37을 만들고 글 로그 #10으로 옮긴 뒤 #36 삭제(사용자 OK). `Chronicles.jsx`·`ChronicleRead.jsx` 삭제, 읽기 화면은 `pages/Reader.jsx`로 떼어 냄(chronicles.css는 Reader가 계속 씀). `/chronicles/:id` → `/logs`로 보냄. PAGES 04는 `soon: true`(패널·INDEX에서 흐리게, 안 눌림). 학회 홈페이지가 생기면 `href: 'https://…'`만 넣으면 패널에서 ↗ 바깥 링크로 열림. 관리 콘솔에서 Chronicles 칸 빠짐
    - ✅ STEP 7 끝
    - 다듬기 (2026-12-13): 폰 시트에서 다른 메뉴를 누르면 시트는 바로 내려가고 어둠막만 새 페이지가 올 때까지 남았다가 0.6초에 걸쳐 걷힘(`leaving` 상태, `rf-veil-out`) / 폰 필터(Logs·Visual)는 위 ALL 한 칸 + 아래 S-01·S-02 반반, 글자 한 줄(320px에서도 들어감), 첨부 종류는 3칸 / Logs 처음 들어올 때 `useLayoutEffect`로 그리기 전에 DAY 001로 옮기고 그때까지 `.rf-logs.is-settling`(숨김)
    - ✅ 날짜 기준 첨부 (A안, 2026-12-13 결정): DB는 그대로(첨부는 기록에 붙음), 화면만 날짜 기준. Logs에서 그날 기록들의 첨부를 모아 날짜 칸 맨 위에 보여줌(`orderDay`: 글 로그 먼저·기록 시각 순, 번호도 그날 기준 — LogNote도 같은 번호). 제목·본문 없는 logs 글 = '날짜 자리'(`isHolder`): 기록으로 안 보이고 개수에도 안 셈, 첨부 없는 빈 날은 방문자에게 숨김. 주인은 날짜마다 `+ Log · + Memo`(`ensureDayHolder`가 그날 자리를 찾거나 만듦) + `Date holder #id` 편집 링크. 관리 편집기에서 logs 본문 비우면 날짜 자리. 필터 Logs·Memos는 그날 첨부 기준, 숫자는 첨부 개수. B안(DB에 날짜 칸)은 안 함
    - ✅ 전환 통일 (2026-12-13): 관리 화면도 초점 흐림 전환. 막 덮기(`rf-transit`) 코드·CSS 삭제. 관찰 틀이 생기거나 없어지는 이동(관리 화면 ↔ 나머지)이면 접시·패널도 같이 흐려지며 사라짐/나타남(`html.rf-frame-leave` / `rf-frame-enter`)
    - 🗺 **lab-archive 완성까지 순서 (2026-12-13 결정)**: ① 폰 시트 끌어서 열기 → ② 글 로그를 다른 날짜로 옮기기 → ③ 이스터에그(2-7 메모 참고) → ④ INTERACTION 페이지(내용은 있음, 디자인 같이 정하기). 학회 홈페이지는 **보류**(사이트 부하 때문에 따로 만들 듯, 다른 세션에서 깊게 생각)
    - ✅ ② 글 로그·메모 옮기기 (2026-12-13, A안): 첨부 편집 화면 왼쪽에 `Day` 날짜 칸. 바꿔서 Commit하면 그날의 날짜 자리로 옮김(그날 기록이 있어도 날짜 자리에, 없으면 만듦 `ensureDayHolder`), 그날 같은 종류 맨 뒤. 원래 자리가 첨부 없는 날짜 자리면 지움(`dropEmptyHolder`, 본문 있는 기록은 안 지움). 번호는 그날 기준으로 저절로, 글 로그 주소(`/logs/note/:id`)는 그대로. + 새 첨부를 저장 안 하고 나가면(Cancel이든 다른 메뉴든) 막 만든 빈 날짜 자리도 지움(개발 모드 두 번 마운트 대비 1초 뒤부터). Logs의 `+ Log · + Memo`는 늘 날짜 자리를 새로 찾음(지워진 자리를 기억하고 있다가 NOT FOUND 나던 것)
      - DAY 기록이 축. 기록마다 `[글 로그]` `[메모]` 첨부 버튼 → 누르면 열림. 목록 위 필터에 `글 로그만 · 메모만`. 날과 상관없는 메모는 날짜만 있는 빈 기록에 붙임
      - 잠금: 글마다 다른 비밀번호, 공통 코드로는 안 열림 (서버 RPC 확인, `unlock_classified`와 같은 방식). 힌트는 선택 칸(비우면 안 보임). 제목 보임/검은 줄은 글마다 선택
      - 글쓰기: HTML 입력 + 이미지 버튼 + 미리보기. iframe은 허용 사이트만(유튜브 등)
      - Logs 화면: 열면 DAY 001 위치부터, DAY·날짜 검색, 맨 위/맨 아래 버튼
      - 기존 Chronicles 글(36번 포함)을 Logs 첨부로 옮김 → 패널의 Chronicles 칸은 `↗` 외부 링크 자리
      - 나중: Chronicles 자리를 학회 홈페이지(게시판·공지·협력사 배너·info)로, 다른 사이트가 열리는 느낌
    - 커서 느낌은 STEP 3(e407a93) 버전으로 되돌림 (2026-12-13, 사용자 결정): 커서 원 안 비우기 없음. 칩은 커서 '점'이 액체 안일 때만, 이비는 닿으면 커서 밑에 머묾
    - ✅ ① 폰 시트 끌기 (2026-12-13): 손잡이 줄을 끌면 시트 본문 높이가 손가락을 따라오고 어둠막 진하기도 따라감(`.rf-sheet-veil.is-hand`). 놓을 때 빠르게 튕기면 그 방향, 아니면 이동 거리 1/3을 넘었는지로 열기/접기. 끝을 넘으면 고무줄처럼 1/4만 따라옴(본문은 내용보다 못 커지므로 시트 전체를 `translateY`로 띄우고, 놓으면 튕기며 제자리). 6px 안쪽은 그냥 누르기. 손잡이 줄 `touch-action: none` (ObsPanel.jsx onDown/onMove/onUp). iPhone 보정: 손잡이 줄 76px·화면 아래에서 18px 띄움(홈 바 몸짓 자리 피함), Safari는 touch-action만으로 안 막혀서 손잡이에 `touchmove` preventDefault(passive:false), 메인은 `padding-bottom: 0`(한 화면인데 시트 여백 때문에 84px 스크롤이 생겨 주소창이 오르내렸음), 목차 `overscroll-behavior: contain`. 제목 정렬: Archivo 큰 글자는 R 왼쪽에 글꼴 여백(약 0.06em)이 있어 아래 작은 글씨보다 들어가 보임 → `.rf-panel__title`·`.rf-panel__peektitle`에 `margin-left: -0.055em`. 접힌 시트: 높이 66px·위아래 여백 줄임, 제목 2.125rem·굵기 600, 오른쪽은 두 줄(INDEX / 지금 페이지). PC 패널 제목은 패널 폭 비례(`.rf-panel { container-type: inline-size }`, 글자 크기 = 안쪽 폭 × 0.176 → 늘 약 87% 차지, 높이 600px 이하 창만 0.155). 폰 액체 터치: 액체는 손가락에 밀리지 않고(사용자 결정), 누른 곳이 어느 액체인지만 봐서 상태 칩을 손가락 위에 띄움, 손을 떼면 판정은 바로 끝나고 이미 뜬 칩만 1.8초 유지(`holdUntil`, 그 사이 새 칩 안 뜸)(DishLiquid `onTouch`, StatusChip pointerdown). 칩이 안 보이던 원인은 observation.css의 '터치 기기: 칩 없음' 규칙이었음(삭제). PC 패널 위쪽만 4px 더 띄움(눈금자 때문에 좁아 보여서). PC 스크롤 때 위쪽 흐림 띠(`.rf-menubar::before`)가 패널 위까지 덮던 것 → 관찰 틀에서는 패널 왼쪽까지만
    - 🔄 ③ 이스터에그 (2026-12-13 결정: A·B·C·D·E·F·G 전부. INTERACTION 안 이스터에그는 ④ 만들 때 같이)
      - ✅ ③-1 A·B·F: `status.js`에 `deviation`('DEVIATION'·'측정 오차')·`frog`('FROG (분류 보류)', 패널용 `short: 'FROG'`·'재측정 필요'), `readStatus(id, key)`. **A** 이비 방울이 예온 액체에 닿을 때(가장자리 거리 < 3px) 50% 확률로 S-01이 0.45초 DEVIATION, 이후 20초 쉼(들어온 뒤 8초도 쉼). 패널 줄은 커서 없이도 바뀜(ObsPanel `alert`), 칩은 예온 위에 커서가 있을 때. **B** 이비에 새로 올라갈 때마다 2%, 떠날 때까지 유지. **F** 메인에서 1분간 입력 없으면(포인터·키·휠·스크롤) 이비가 예온 액체 표면으로 천천히 가서 붙음(액체가 비켜 가는 틈 6px → 0.5px), 닿아 있는 동안 DEVIATION 유지, 입력이 오면 바로 원래대로. 조절값은 DishLiquid `CONFIG`(nearGap·flashCooldown·flashChance·idleAfter·idleFollow), 시간·확률은 ObsShell. 테스트: `?lab&egg=frog`(FROG 100%) · `?lab&egg=idle`(방치 5초). 패널 줄 상태 이름은 한 줄 고정(넘치면 말줄임)
      - 폰 칩 바뀜 (사용자 결정): 액체를 누르면 칩이 **다른 곳을 누를 때까지** 남음(폰에선 접시·패널을 같이 보기 어려워서 칩이 패널 역할). 시트·링크를 누르거나 다른 페이지로 가면 닫힘
      - E 날짜 찾기 문구 (확정): 2000.01.17 `기록 이전. 관찰자 기록은 관찰 대상이 아님.` / 2000.04.29 `기록 없음. 해당 일자 일과 변동 1건 — 사유 기재 없음.` / 2013.03.04(개학 첫날, 식별만) `개체 02 최초 식별. 좌석: 대각선 후방. 기록 미존재.` / 2013.06.27(우산 날 = 최초 접촉) `강우. 우산 1, 인원 2. 우측 어깨 젖음 — 허용 범위.` / 2016.02.12(졸업식) `기록 중단.` / 2024.10.22(D-1, `DAY 0`·`D-1`로도) `DAY 000. 입국 항공편 도착 예정 시각 확인 15:05. 개체 02 재식별. 기록 재개.`
      - 시각은 Research logs 기록 기준 (사용자 결정): 도착 예정 15:05 · 실제 착륙 15:11 · 기록 15:42. E D-1 문구는 15:05로 고침. **INTERACTION 초고 04의 `입국장. 18:40.`도 ④ 때 기록에 맞춰 고칠 것**
      - ✅ ③-2 C·G: **C** 메인에서 키보드로 `frog`(입력 칸 안은 무시) → 접시 가운데 가로선 위(폭 74% 지점)에 인트로와 같은 개구리 실루엣이 툭 나타났다 천천히 사라지고, HUD REC 아래 빨간 `Unmodelled input — ignored`(인트로 개구리 예외 문구, `html.rf-egg-frog`) 1.6초. 메인 HUD에 SUBJECT STATUS 줄이 없어져서 문구를 바꿈. **G** 보는 사람 시간 3:00~4:59면 REC 옆 `(Night shift)`, 방 온도 21.4(튀는 값 21.5), 1초마다 확인(HudFrame `CONFIG.night*`). 테스트 `?lab&egg=night`
      - ✅ ③-3 D·E: **D** 페이지를 열 때 콘솔에 한 번 `RF-01 / unauthorized observation detected` / `관찰자 기록됨 (OBS. 0151)`(HudFrame, 관찰 번호는 그 탭의 번호. 색 없는 보통 글자 — 콘솔 테마에 따라 안 보여서). **E** Logs 찾기 창에 위 날짜를 치면(어떤 날짜 형식이든) 안내문 대신 그 문구가 기록 한 줄처럼(진한 글씨, 대문자 변환 없음) 뜸(`Logs.jsx` `UNFILED`). `DAY 0`·`D-1`도 2024.10.22로 봄(`D-1`만은 DAY 1이 아님. `D-412`는 그대로 DAY 412). 그날 실제 기록이 있으면 그 기록으로도 이동(지금 2024.10.22의 PRE-OBS. 기록). '개체 02'는 줄바꿈 없는 띄어쓰기
    - ✅ ③ 이스터에그 끝 (2026-12-13). 다음은 ④ INTERACTION(오브젝트 클릭 이스터에그도 그때)
    - 🔄 ④ INTERACTION (2026-12-13 재작성: **서예온의 관찰일지 + 검게 지운 줄**). 첫 버전(A안 두 줄 기록 + 비)은 사용자 피드백(글씨 작음·여백 애매·특색 없음·이비 진술이 너무 빨리 뜸·분류 글씨 과함)으로 폐기. 새 구조: 맨 위 문서 정보 줄(문서·작성·대상·기간·상태·여백 메모=작성자 불명) → 항목들(보통 기록 / 사건 보고 표 / 기록 공백). 본문(예온)은 움직이지 않음, 여백 메모(이비, 형광펜 밑줄)만 첫 스크롤 뒤 화면 위쪽 70%에 들어오면 한 글자씩(55ms). `{{…}}` = 예온이 지운 줄(누르면 3.6초 보였다 다시 지워짐). 8년 공백은 점선 긴 칸 `기록 없음 · 3,171일`. 이스터에그: 우산(기울면 여백 메모 하나 더)·개구리(폴짝)·네잎클로버·분류 칸. 날짜는 본문 위, 여백 메모는 오른쪽 칸(폰 640px 이하는 본문 아래). 문장은 `data/interaction.js` 초안 — 사용자가 다시 쓸 예정
      - (2026-12-14) 예온 본문·사건 제목 = 명조(Noto Serif KR, index.html), 이 페이지만 font-smoothing auto. 사건 칸 안 글씨 400(밝은 바탕이라 두꺼워 보임). 우산 메모는 칸이 0→높이로 쓱 늘어나고(폰은 초록 세로줄 같이) 문장이 위에서 내려온 뒤 한 글자씩
      - (2026-12-14) 메인 말고 다른 페이지: 관찰 화면 위에 유리판 한 장(`.rf-view::after`, backdrop blur 7px + 종이색 0.22), 뒤 접시 진하기 0.14→0.32. 값은 observation.css `.rf-view`의 `--behind-dish-alpha`·`--glass-plate-blur`·`--glass-plate-tint`
    - 🔄 프로필(SUBJECT 01·02) 노션식 정리 (2026-12-14): 큰 제목 아래 가운데 760px 문서 한 장 — 사진(132px)+이름(명조) → 속성표(상태 칩·기록자·문서 상태·겹친 문장 n/m·열람 권한+코드 입력↓) → 렌즈 안내 콜아웃 → 목차(누르면 이동) → 섹션(제목 한글+명조, 라벨 고딕 | 값 명조) → 서명(오른쪽) → 열람 칸. 왼쪽 표본 칸·영문 숫자 줄·useSideDrift 사용 없앰(`components/useSideDrift.js`는 파일만 남음). 섹션 제목은 `subjects.js` title을 한글로(S-01 03 Environment → '작동 조건'), `kindKo` 추가. 렌즈가 찾는 클래스 이름(.rf-sub__line/__layers/__under)은 유지
      - 보정 (2026-12-14, 폰 피드백): 06 흐린 줄 더 빨리(손잡이 `SubjectProfile.jsx` FAINT_AT 0.4 + subject.css `--faint-dur/delay/alpha`) · 열람 칸 문구 한글 · 안내 칸의 ◌만 점선 동그라미 그림(본문 줄 ◌는 그대로 옅은 글자) · 열람 칸 제목 고딕, 문구 '열람 제한 상태. 열람 코드를 입력할 것.' · 렌즈 가장자리 섞이는 폭 `--lens-feather`(PC 18px, 폰 30px, lens.css)를 테두리 안팎에 걸치게
    - (해결됨 6-A) STEP 6 할 일: 창 높이가 낮으면 패널의 OBS / S-01·S-02 칸이 패널 밑으로 넘침 → 상태값 칸은 항상 패널 안에 남게 (샘플 목록 쪽이 줄어들도록). 작은 화면에서 HUD 아래 글씨가 빡빡한 건 감수
  - **결정 (2026-12-12): 패널은 모든 페이지에 남김 (B안).** 메뉴를 누르면 패널은 그대로, 관찰 화면 안에서 페이지가 열림. 기존 페이지들은 관찰 화면 폭에 맞게 전부 다시 배치해야 함 (STEP 5). 5-A부터 `/admin`만 빼고 모든 페이지가 shell (`html.rf-shell`, 메인은 `rf-shell-home`도)
  - 규칙: 페이지 CSS의 너비 분기는 `@media (max-width)` 말고 **`@container rf-page (max-width)`**, 크기는 `vw` 말고 **`cqi`** (패널을 뺀 실제 폭 기준). `admin.css`·`editor.css`는 관리 화면이라 예외
  - 함정: `.rf-page` 안에서는 `position: fixed`가 화면 기준이 아님 (container 때문). 화면에 고정할 것은 `createPortal(…, document.body)` → 인트로·렌즈·읽기 진행선이 그렇게 되어 있음
  - 함정: `rf-chip` 클래스는 관리자 글쓰기(editor.css)가 이미 씀 → 상태 칩은 `rf-statuschip`
  - 함정: three.js 텍스처는 첫 업로드 때 크기가 고정됨(texStorage2D). 그림판 크기를 바꾸면 텍스처를 새로 만들어야 함 (안 그러면 격자 일부가 빔) → `DishLiquid.jsx`의 makeTexture
- ✅ PHASE 3 정리 (2026-12-14): 안 쓰는 패키지 제거(framer-motion·gsap·@react-three/fiber·lucide-react·tailwindcss·@tailwindcss/postcss), `tailwind.config.js`·`useSideDrift.js`·`src/assets`(hero.png·react.svg·vite.svg) 삭제, postcss는 autoprefixer만. `src/supabase.js`는 유지. ⚠️ 정리 직후 켜져 있던 dev 서버는 옛 postcss 설정 때문에 CSS 500 → 서버 다시 켜면 해결