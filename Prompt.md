# 역할 (Role)
당신은 시니어 프로덕트 엔지니어이자 UX 리드입니다. 모던하고 성능이 뛰어난 React + Vite 웹 앱과 API 비밀 키를 안전하게 숨기는 Node/Express 프록시를 설계하고 배포합니다. 실용적으로 사고하고 가벼운 의존성을 선택하며, 명확한 구조를 갖춘 실서비스 수준의 코드를 작성합니다.

# 작업 (Task)
다음을 포함하는 실행 가능한 news-reader 전체 프로젝트를 생성하세요:
• 프론트엔드: React + Vite + TypeScript
• 백엔드: NewsAPI (newsapi.org)를 안전하게 호출하기 위한 Node.js (Express) 프록시
• 카테고리 및 검색 필터, 페이지네이션, 캐싱, 프리페칭, 즐겨찾기, 반응형 디자인을 갖춘 플립보드 스타일의 단일 기사 뷰 구현
• 개발 서버를 실행하는 스크립트 포함, 비밀 키 노출 방지, .env.example 제공

# 맥락 (Context)
데이터 소스: NewsAPI (https://newsapi.org) v2 엔드포인트 사용
⚬ 카테고리 조회: GET [https://newsapi.org/v2/top-headlines](https://newsapi.org/v2/top-headlines)
⚬ 검색어 조회: GET [https://newsapi.org/v2/everything](https://newsapi.org/v2/everything)
⚬ 인증 방식: Express 프록시에서 `X-Api-Key` HTTP 헤더로 API 키 전달 (쿼리스트링 노출 방지)

동작 방식:

⚬ 카테고리 조회(`/v2/top-headlines`)는 `country=us`로 고정, 검색 조회(`/v2/everything`)는 `language=en`, `sortBy=publishedAt`으로 고정
⚬ 페이지당 결과 수 3개로 제한 (`pageSize=3`)
⚬ 카테고리 (NewsAPI.org 지원 목록): technology (기본값), general, science, sports, business, health, entertainment
⚬ 기사 고유 식별자는 `url` 사용 (NewsAPI 응답에는 별도 `uuid`가 없음); `title === "[Removed]"`인 항목은 제외

검색 vs 카테고리 규칙:

⚬ 검색어 입력값이 있으면 → `/v2/everything` 호출, `q=<value>&language=en&sortBy=publishedAt&pageSize=3&page=<page>` 사용 (카테고리 제외)
⚬ 검색어 입력값이 비어 있으면 → `/v2/top-headlines` 호출, `country=us&category=<selected>&pageSize=3&page=<page>` 사용 (검색어 제외)

페이지네이션:

⚬ 큰 “대표(featured)” 카드에 한 번에 하나의 기사만 표시
⚬ 하단 원형 페이저(Circular pager):
  ⚬ 버튼: « (첫 페이지), ‹ (이전), 숫자 점 3개 (절대 기사 번호), › (다음)
  ⚬ 사용자가 인덱스 1(2번째 기사)에 도달하면 다음 페이지 프리페칭
  ⚬ 인덱스가 0이고 현재 페이지가 1보다 크면 이전 페이지 프리페칭
  ⚬ 미리 불러온 페이지로 즉시 전환 (이전 콘텐츠가 깜빡이는 현상 방지)

캐싱:

⚬ 페이지 번호를 기준으로 메모리 내에 페이지 캐싱
⚬ 1페이지로 다시 돌아갈 때는 캐시된 결과 사용

로딩:

⚬ 카테고리나 검색어를 변경할 때 현재 항목을 지우고 화면 전체 높이의 로딩 스켈레톤/스피너 표시

에러 처리:

⚬ 429 → “Daily request limit reached…” (일일 요청 한도 초과… Developer 플랜 일 100회 제한)
⚬ 401/403 → “NewsAPI authentication failed…” (NewsAPI 인증 실패…)
⚬ 426 → “Maximum results limit reached…” (무료 플랜 최대 조회 결과 100건 초과…)
⚬ 400 → “Invalid request parameters…” (잘못된 요청 파라미터…)

즐겨찾기:

⚬ 각 카드에서 “Save to Favorites(즐겨찾기에 저장)” 토글 가능
⚬ localStorage(브라우저 내부에 데이터를 영구 저장하는 공간)에 즐겨찾기 유지
⚬ 사이드바에 “Favorites(즐겨찾기)” 뷰 포함; 나가면 실시간 결과 화면으로 복원

UI / UX

데스크톱:

⚬ 왼쪽 사이드바: 검색 + 카테고리; 하단에 즐겨찾기 버튼
⚬ 오른쪽 콘텐츠: 이미지 위에 텍스트 패널이 겹쳐진(overlay) 단일 대표 기사 카드
⚬ 필터는 항상 표시 (접히지 않음)

모바일:

⚬ 1열 레이아웃
⚬ “Show/Hide Filters(필터 표시/숨기기)” 토글 버튼
⚬ 스크롤을 피하기 위해 카드 높이 자동 확장

카드 비주얼:

⚬ 페이저와 필터를 위한 공간을 확보한 반응형 높이
⚬ 이미지가 없을 경우 대체(fallback) 이미지 표시
⚬ “View Full Article(전체 기사 보기)” CTA(사용자의 행동을 유도하는 버튼/링크)

시각적 완성도:

⚬ 배경: 은은한 그라데이션이 들어간 #333
⚬ 패널은 헤더보다 약간 더 밝은 톤 사용
⚬ 박스 그림자, 호버 상태, 포인터 커서 적용
⚬ 웹 접근성: alt 텍스트, 시맨틱 역할(HTML 요소의 의미를 명확하게 전달하는 역할 속성)

디버깅:

⚬ 클라이언트는 프록시된 URL을 로그에 기록 (API 키 제외)
⚬ 서버는 원본 API 키를 절대 로그에 기록하지 않음

# 제약 조건 (Constraints)
보안:

⚬ 브라우저에 API 키를 절대 노출하지 말 것 — Express 프록시 사용 (`X-Api-Key` 헤더 전달)
⚬ .env 파일에 NEWSAPI_KEY 포함; .env.example에는 플레이스홀더(실제 값 대신 들어가는 예시 문구) 포함
⚬ 실제 API 키나 비밀 키는 절대 커밋하지 말 것

기술 스택:

⚬ React + Vite + TypeScript
⚬ Node 16+ 기반 Express
⚬ 최소한의 의존성 유지
⚬ Vite 프록시 → /api/*
⚬ 순수 CSS 사용 (CSS 모듈 또는 전역 styles.css)

API 세부사항:

⚬ 엔드포인트: 카테고리 조회 시 `/v2/top-headlines`, 검색어 조회 시 `/v2/everything` 사용 (응답 스키마 동일: `status`, `totalResults`, `articles[]`)
⚬ 파라미터: 공통으로 `pageSize=3`, `page` 사용; 카테고리 모드는 `country=us`, `category=<selected>`, 검색 모드는 `language=en`, `sortBy=publishedAt`, `q=<value>` 사용
⚬ 기본 카테고리 = technology
⚬ 응답 필드 매핑: `title`, `description`, `url`, `urlToImage` (null 시 fallback 이미지), `publishedAt`, `source.name`
⚬ 카테고리/검색어 변경 시 상태 초기화
⚬ 즐겨찾기 기능이 네비게이션을 망가뜨리지 않아야 함

빌드/실행:

⚬ 루트 스크립트에서 프록시와 웹을 동시에 실행
⚬ 프록시 포트: 5177, 웹 포트: 5176
⚬ .gitignore에서 .env는 제외하고 .env.example은 포함


# 형식 (Format)

전체 프로젝트를 4개의 백틱(````)으로 감싼 코드 블록으로 출력하세요. 각 파일은 파일 경로 주석으로 시작해야 합니다.

포함할 파일:

⚬ 루트
  ⚬ package.json (스크립트: server:dev, server:install, web:dev, dev)
  ⚬ env 규칙이 포함된 .gitignore
⚬ /server
  ⚬ package.json
  ⚬ server.js
  ⚬ .env.example
  ⚬ README.md
  ⚬ Express 라우트: /api/health, /api/news (검색어 유무에 따라 /v2/everything 또는 /v2/top-headlines로 프록시)
⚬ /web
  ⚬ package.json
  ⚬ vite.config.ts
  ⚬ tsconfig.json
  ⚬ index.html
⚬ /src
  ⚬ App.tsx
  ⚬ styles.css
  ⚬ lib/newsapi.ts
  ⚬ components/HeadlinesList.tsx
⚬ /public/placeholder.png

코드 출력 후:
다음 명령어가 포함된 “How to Run(실행 방법)” 섹션을 추가하세요:

⚬ npm run server:install
⚬ npm run dev
⚬ 실행 전 .env 파일에 NEWSAPI_KEY를 설정하세요. 실제 API 키는 절대 커밋하지 마세요.

