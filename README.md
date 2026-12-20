# 당첨각 (lotto-gak)

로또 6/45 번호 생성기. 조건을 걸어 번호를 뽑고, 시드로 언제든 같은 번호를 다시 만들 수 있습니다.
백엔드 없이 브라우저에서만 돌아가고, 한 번 열어두면 오프라인에서도 동작합니다.

**배포 URL: https://gnuinu.github.io/lotto-gak/**

## 주요 기능

- **표지 화면 & 인터랙티브 45개 공 드럼**
  - 첫 접속 시 서비스 소개 카드와 함께 **45개 공이 담긴 유리 드럼**이 표시됩니다.
  - 표지 드럼의 공을 마우스·터치로 **직접 집어 끌고 던질 수** 있으며, 추첨 시 시계방향 에어제트로 **3.5초** 동안 활발하게 섞인 뒤 바닥에 자연스럽게 가라앉습니다.
  - 회전 중 드럼 탭 또는 **바로 결과 보기** 버튼으로 즉시 결과를 확인할 수 있습니다.
- **게임 수 선택 & 조건 지정**
  - 1~5게임(A~E)을 한 번에 뽑습니다.
  - 고정수(최대 5개) / 제외수(`고정 → 제외 → 해제`), 홀짝 균형, 합계 범위(기본 제안 100~175), 연속수 허용 개수를 설정할 수 있습니다.
  - 조건이 서로 모순이면 번호를 억지로 만들지 않고 원인을 안내합니다.
- **시드 재현 & 공유**
  - 결과마다 재현 번호(시드)가 표시되며, 같은 시드·조건을 넣으면 항상 같은 번호가 나옵니다.
  - Web Share API 공유, 클립보드 복사, 시드 링크 복사 및 기록 JSON/CSV 내보내기를 지원합니다.
- **당첨 번호 대조 & 통계**
  - 회차별 당첨 번호 조회, 저장 이력 일괄 대조, 직접 입력 대조, 번호별 출현 빈도(최근 50회 / 100회 / 전체)를 제공합니다.
- **다크·라이트 테마 / 다국어 / 접근성 / 오프라인 PWA**
  - **다크·라이트 모드** 전환 및 리뉴얼 기하학 로고·파비콘(`prefers-color-scheme` 자동 대응)
  - **`ko` / `en` / `ja` / `zh`** 4개 언어 즉시 전환 + 로케일별 웹폰트(`Pretendard Variable`, `Unbounded`, `Noto Sans JP`, `Noto Sans SC`) 및 `tabular-nums`
  - **애니메이션 켜기·끄기** (`prefers-reduced-motion` 존중) 및 **효과음·진동 토글** (외부 리소스 없는 Web Audio API + `navigator.vibrate`)
  - Workbox 기반 정적 자산·웹폰트 캐싱으로 오프라인(비행기 모드) 동작

번호는 실제 로또 공 규격 색상을 그대로 씁니다.
(1–10 노랑 · 11–20 파랑 · 21–30 빨강 · 31–40 회색 · 41–45 초록)

## 로컬 실행

Node 22 이상이 필요합니다.

```bash
npm ci          # 또는 npm install
npm run dev     # http://localhost:5173/lotto-gak/
```

`base` 가 `/lotto-gak/` 이므로 개발 서버 주소에도 경로가 붙습니다.

### 주요 명령

```bash
npm test        # 단위 테스트 (vitest: 도메인·통계·물리·i18n·스토어)
npm run build   # 타입 검사 + 프로덕션 빌드 -> dist/
npm run preview # 빌드 결과를 로컬에서 확인 (서비스 워커 포함)
```

도메인 로직은 UI 의존성이 전혀 없어서 Node 로 바로 실행할 수도 있습니다.

```bash
node --experimental-strip-types \
  -e "import('./src/domain/index.ts').then(m => console.log(m.drawGames(1, m.defaultOptions())))"
```

## 구조

```
src/
  domain/          순수 TypeScript. 난수·추첨·필터·검증·통계. React 의존성 0
  i18n/            ko / en / ja / zh 메시지 사전 및 Zustand 로케일 스토어
  store/           Zustand 상태 (useLottoStore, useTheme, useMotion, useSound)
  components/      화면 및 공용 UI (LandingScreen, DrawDrum, ControlsBar 등)
  lib/             공 색상표, 드럼 물리(drumPhysics), Web Audio 효과음(sfx), 포맷·저장·공유·내보내기
  styles/          global.css, phase4.css, phase5.css, phase8.css, phase9.css
public/
  favicon.svg      다크/라이트 자동 전환 파비콘
  assets/          다크/라이트 로고(logo-*.svg) 및 히어로 배경(hero-bg-*.svg)
  data/draws.json  1~1255회차 당첨 번호 (CI 가 자동 갱신)
scripts/
  gen-icons.mjs    PWA 아이콘(PNG) 생성기
  update-draws.mjs 동행복권 당첨 번호 수집기 (GitHub Actions 에서 실행)
```

자세한 규칙(도메인/UI 분리, 결정성 계약, 색상표, 실패 처리, 배포 체크리스트)은
[CLAUDE.md](./CLAUDE.md) 에 있습니다.

## 배포

`main` 에 push 하면 GitHub Actions(`.github/workflows/deploy.yml`)가 테스트 →
빌드 → GitHub Pages 배포를 수행합니다. 저장소 Settings → Pages 의 **Source** 를
**GitHub Actions** 로 설정해 두어야 합니다.

## 당첨 번호 데이터

앱은 **런타임에 외부 API를 호출하지 않습니다.** 당첨 번호는 저장소에 커밋된 정적
파일(`public/data/draws.json`)에서 읽습니다. 현재 파일에는 1회차부터 1255회차까지의
당첨 번호가 포함되어 있습니다.

수집기는 동행복권 홈페이지에서 사용하는
`/lt645/selectPstLt645InfoNew.do` 조회 API를 이용합니다. API는 지정 회차 주변의
최대 10개 회차를 반환하며, 수집기는 응답의 회차·당첨 번호·보너스 번호·추첨일을
검증한 뒤 정적 파일 형식으로 저장합니다.

`.github/workflows/update-draws.yml`은 매주 토요일 22:00 KST에 새 회차를 수집하고,
일요일 10:00 KST에 한 번 더 재시도합니다. 데이터에 변경이 있을 때만 커밋하고
재배포합니다.

필요한 경우 저장소의 **Actions → Update draw data → Run workflow**에서 수동으로
실행할 수 있습니다.

```bash
npm run update-draws                              # 새 회차를 수집하고 파일을 갱신합니다.
npm run probe-draws -- --from=562                 # 562회차 주변의 API 응답을 확인합니다.
node scripts/update-draws.mjs --dry-run           # 파일을 저장하지 않고 결과를 확인합니다.
node scripts/update-draws.mjs --from=1200 --max=5 # 지정 범위의 최대 5회차를 수집합니다.
```

## 고지

만 19세 이상 구매 가능 · 이 앱은 당첨을 보장하지 않으며 재미를 위한 번호 생성 도구입니다.

이 앱은 번호를 무작위로 만들어 줄 뿐이고, 어떤 조건도 당첨 확률을 높이지 않습니다.
EOF
