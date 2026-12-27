# News Reader

[NewsAPI.org](https://newsapi.org/) 기반의 플립보드(Flipboard) 스타일 뉴스 리더 웹 애플리케이션입니다.  
프론트엔드(`React + Vite + TypeScript`)와 API 키를 서버 측에 안전하게 숨기는 프록시(`Express` / `Vercel Serverless Functions`)로 구성되어 있습니다.

## 주요 기능

- **한국어 우선 조회 + 영어 전환/자동 폴백**
  - 기본으로 한국어 기사(`lang=ko`)를 먼저 가져오며, 1페이지 한국어 결과가 0건이면 자동으로 영어 기사로 폴백합니다.
  - 사이드바 상단에서 `한국어` / `English`를 언제든 전환할 수 있습니다.
- **카테고리 및 검색 필터**
  - 지원 카테고리(7개): `technology`(기본값), `general`, `science`, `sports`, `business`, `health`, `entertainment`
  - 검색어가 있으면 검색 모드로, 비어 있으면 카테고리 모드로 동작합니다.
- **플립보드 스타일 단일 기사 뷰 & 원형 페이지네이션**
  - 한 번에 하나의 대표 기사를 이미지 오버레이 카드로 표시하며, 이미지가 없거나 로드 실패 시 대체 이미지(`/placeholder.png`)를 사용합니다.
  - 전체 기사 수가 **9개 이하**이면 전체 페이지 번호를 모두 표시하고, 9개를 초과하면 현재 페이지 묶음(3개)을 표시합니다.
  - 키보드 좌/우 방향키(`←`, `→`) 탐색을 지원합니다.
- **메모리 캐싱 & 인접 페이지 프리페칭**
  - 필터(언어/카테고리/검색어)별 페이지 결과를 메모리에 캐싱합니다.
  - 2번째 기사 도달 시 다음 페이지를, 1번째 기사(2페이지 이상)에서는 이전 페이지를 백그라운드에서 미리 불러옵니다.
- **즐겨찾기**
  - 기사별로 즐겨찾기를 토글하고 `localStorage`에 영구 저장합니다.
  - 즐겨찾기 뷰 진입/이탈 시 실시간 피드 탐색 상태가 그대로 복원됩니다.
- **반응형 UI**
  - 데스크톱: 좌측 고정 사이드바 + 우측 대표 기사 카드 및 페이저
  - 모바일: 1열 레이아웃 + `Show Filters / Hide Filters` 토글 버튼

## 기술 스택

- **Frontend:** React 19, Vite 6, TypeScript 5, 순수 CSS
- **Backend / Proxy:** Node.js (18+), Express 4, `dotenv`, Vercel Serverless Functions
- **Data Source:** NewsAPI.org v2 (`/v2/everything`, `/v2/top-headlines`, `X-Api-Key` HTTP 헤더 인증)

## 프로젝트 구조

```text
News-Reader/
├── api/                     # Vercel Serverless Functions (/api/health, /api/news)
│   ├── health.js
│   └── news.js
├── lib/
│   └── newsService.js       # Express와 Vercel 함수가 공유하는 NewsAPI 프록시 로직
├── server/                  # 로컬 개발용 Express 프록시 서버 (포트 5177)
│   ├── .env.example
│   ├── package.json
│   ├── README.md
│   └── server.js
├── web/                     # React + Vite + TypeScript 프론트엔드 (포트 5176)
│   ├── public/
│   │   ├── favicon.ico
│   │   ├── favicon.svg
│   │   └── placeholder.png
│   ├── src/
│   │   ├── components/
│   │   │   └── HeadlinesList.tsx
│   │   ├── lib/
│   │   │   └── newsapi.ts
│   │   ├── App.tsx
│   │   ├── main.tsx
│   │   └── styles.css
│   ├── index.html
│   ├── package.json
│   ├── tsconfig.json
│   └── vite.config.ts
├── package.json             # 루트 실행 스크립트
├── vercel.json              # Vercel 배포 설정
└── .gitignore
```

## 시작하기 (로컬 실행)

### 1. API 키 설정

[NewsAPI.org](https://newsapi.org/register)에서 무료 Developer API 키를 발급받은 뒤 `.env` 파일을 생성합니다.

```bash
cp server/.env.example server/.env
```

`server/.env` (또는 프로젝트 루트의 `.env`)에 API 키를 입력합니다:

```env
NEWSAPI_KEY=your_actual_newsapi_key
PORT=5177
```

> 실제 `.env` 파일과 API 키는 절대 Git에 커밋하지 마세요. (`.gitignore`에 기본 제외 처리되어 있습니다.)

### 2. 의존성 설치

```bash
npm install
npm run server:install
npm run web:install
```

### 3. 개발 서버 실행

프록시 서버(`http://localhost:5177`)와 웹 앱(`http://localhost:5176`)을 동시에 실행합니다.

```bash
npm run dev
```

브라우저에서 `http://localhost:5176`에 접속합니다.

### 4. 프로덕션 빌드

```bash
npm run build
```

빌드 결과물은 `web/dist`에 생성됩니다.

## API 엔드포인트

| 메서드 | 경로 | 설명 |
| --- | --- | --- |
| `GET` | `/api/health` | 서버 상태 및 `NEWSAPI_KEY` 설정 여부 확인 (키 값은 노출하지 않음) |
| `GET` | `/api/news` | 뉴스 조회 프록시 (`lang=ko\|en`, `category`, `q`, `page`, `pageSize`) |

## Vercel 배포

1. GitHub 저장소를 Vercel 프로젝트로 연결합니다 (Root Directory: `.`).
2. **Project Settings → Environment Variables**에 서버 전용 환경 변수를 추가합니다:
   - `NEWSAPI_KEY`: NewsAPI.org API 키 (`VITE_` 접두사 금지)
3. 배포 후 `https://<배포-도메인>/api/health`에서 `"apiKeyConfigured": true` 응답을 확인합니다.

> **참고:** NewsAPI.org 무료 Developer 플랜은 일 100회 요청, 24시간 기사 지연, 최대 100건 조회 제한이 있습니다.
