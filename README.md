# 지존 최저가 검색기 (`price-hunter` v1.5.1)

디시인사이드 실사용 후기 정찰 + **5대 쇼핑 채널(네이버·다나와·쿠팡·11번가·알리익스프레스)** 병렬 탐색 + **`chrome-devtools` MCP 주력 브라우저 직결 실시간 검증**을 결합한 Antigravity 글로벌 플러그인입니다.

별도 자동화 프로필에 매번 로그인하고 확장 프로그램을 다시 깔 필요 없이, **평소 쓰는 Edge·Chrome·Brave·Vivaldi·Whale 브라우저에 그대로 연결**해 옵션 추가금·품절·죽은 링크·배송비 함정을 실시간으로 걸러냅니다.

---

## 주요 기능

1. **2단계 하이브리드 최저가 탐색**
   - **Stage 1 (사전 정찰)**: 단일 모델 빠른 조회는 `search_web` 병렬 호출로, 추천+전수 비교는 `/swarm` 워커(`dc-scout` + 5채널 스카우트)로 동시 수집합니다.
   - **Stage 2 (`chrome-devtools` MCP 실시간 감사)**: 유력 상위 2–3개 후보와 **쿠팡 직접 검색(`/np/search` 오가닉 + 상위 1–2개 상세 `/vp/products/...`)**을 백그라운드 새 탭에서 직접 열어 옵션 드롭다운 추가금·쿠폰할인·품절·죽은 링크를 확증한 뒤 임시 탭만 닫습니다(WAF 403/캡차 시 우회 없이 목록 폴백).
2. **디시인사이드 실사용 여론 기반 추천**: 모델명 없이 추천을 요청하면 관련 갤러리 공지·개념글·최근 여론에서 바이럴·QC 불량·AS 지뢰를 걸러냅니다(작성자 익명화).
3. **국내 정발 vs 해외직구 분리 & 단위당 단가**: 정발과 직구를 섞지 않고 **무조건부 총액(상품가+배송비)** 기준으로 비교하며, 묶음·용량 상품은 1개당/100g당/100ml당 실단가를 계산합니다.
4. **주력 브라우저 1분 직결 셋업 (`scripts/setup-browser-mcp.mjs`)**: Windows·macOS·Linux에서 기본 Chromium 브라우저를 자동 감지해 `autoConnect` 설정을 원자적으로 생성하고, 팝업 없이 프로세스 단위 포트 소유권까지 진단(`--doctor`)합니다.

---

## 빠른 설치 (3분)

### 사전 요구사항
- **Antigravity**
- **Node.js** `20.19+` / `22.12+` / `23+` (`chrome-devtools-mcp` 실행에 필요)
- **Chromium 144+ 기반 브라우저** (Microsoft Edge, Google Chrome, Brave, Vivaldi, Naver Whale 등)

### 1단계. 플러그인 설치

Antigravity 글로벌 플러그인 경로에 바로 클론하면 즉시 인식됩니다.

**Windows (PowerShell):**
```powershell
git clone https://github.com/kbu3986/price-hunter.git "$env:USERPROFILE\.gemini\config\plugins\price-hunter"
```

**macOS / Linux:**
```bash
git clone https://github.com/kbu3986/price-hunter.git ~/.gemini/config/plugins/price-hunter
```

### 2단계. 평소 쓰는 브라우저에서 원격 디버깅 켜기 (1회)

본인이 주로 쓰는 브라우저 주소창에 아래 주소를 입력하고 **원격 디버깅 허용** 토글을 켭니다.

| 브라우저 | 원격 디버깅 설정 주소 |
| :--- | :--- |
| **Microsoft Edge** | `edge://inspect/#remote-debugging` |
| **Google Chrome** | `chrome://inspect/#remote-debugging` |
| **Brave** | `brave://inspect/#remote-debugging` |
| **Vivaldi** | `vivaldi://inspect/#remote-debugging` |
| **Naver Whale** | `whale://inspect/#remote-debugging` |

### 3단계. `chrome-devtools` MCP 주력 브라우저 직결 셋업

클론한 플러그인 폴더로 이동해 진단 → 적용을 실행합니다. (Windows PowerShell·macOS·Linux 동일 명령)

```bash
cd ~/.gemini/config/plugins/price-hunter

# 1) 현재 브라우저·원격 디버깅 상태 확인 (읽기 전용, 팝업 없음)
node scripts/setup-browser-mcp.mjs --doctor

# 2) 생성될 설정 미리보기 (dry-run)
node scripts/setup-browser-mcp.mjs

# 3) 실제 적용 (기존 mcp_config.json 자동 백업 후 chrome-devtools 항목만 안전 병합)
node scripts/setup-browser-mcp.mjs --apply
```

특정 브라우저나 커스텀 프로필 경로를 직접 지정할 수도 있습니다:
```bash
node scripts/setup-browser-mcp.mjs --browser edge --apply
node scripts/setup-browser-mcp.mjs --browser chrome --apply
node scripts/setup-browser-mcp.mjs --user-data-dir "D:\CustomBrowser\User Data" --apply
```

> **수동 설정이 필요할 때**: [`templates/chrome-devtools-browser.example.json`](./templates/chrome-devtools-browser.example.json)과 [`templates/mcp_config.example.json`](./templates/mcp_config.example.json)을 참고해 경로를 채우세요(Windows에서는 `mcp_config.json`의 `"command"`를 `"npx.cmd"`로 지정).

### 4단계. Antigravity 재로드 & 1회 허용

1. Antigravity에서 `chrome-devtools` MCP 서버를 재로드(또는 Antigravity 재시작)합니다.
2. 첫 브라우저 도구 실행 시 브라우저에 뜨는 **"원격 디버깅 허용"** 팝업을 1회 승인합니다.
3. 연결이 정상인지 다시 확인합니다:
   ```bash
   node scripts/setup-browser-mcp.mjs --doctor
   ```

---

## 선택: 내 카드·멤버십 실체감가 설정

보유 중인 카드·멤버십 기준으로 실체감가까지 계산받고 싶다면 플러그인 폴더에서 예시 파일을 복사해 수정하세요.

```bash
cp skills/price-hunter/references/user-profile.example.md skills/price-hunter/references/user-profile.md
```

`user-profile.md`는 `.gitignore`에 포함되어 있어 `git pull` / `git commit` 시 개인 정보가 올라가지 않습니다. 파일을 만들지 않으면 **무조건부 실결제 총액**으로 순위를 매깁니다.

---

## 사용 예시

- `"가성비 무선 기계식 텐키리스 키보드 디시 찐후기로 추천하고 최저가 찾아와!"`
- `"신라면 120g 40개 쇼핑몰 병렬로 최저가 찾아와!"`
- `"로지텍 MX Master 3S 국내 정발·직구 실구매 최저가 비교해줘"`
- `"자몽 1박스 배송비 포함 실구매 최저가 비교해줘"`

---

## 알아두면 좋은 주의사항 (실측 기준)

- **허용 팝업**: Chromium 144+ 보안 정책상 MCP 서버가 처음 연결되거나 Antigravity 재시작 후 재연결할 때 브라우저에 1회 허용 팝업이 뜹니다(영구 우회 불가). 서버가 살아있는 동안에는 매 호출마다 뜨지 않습니다.
- **브라우저 실행 필요**: `autoConnect`는 이미 실행 중인 브라우저에 붙는 방식이므로, 브라우저가 꺼져 있으면 연결되지 않습니다.
- **백그라운드 탭 (`backgroundNewPages: true`)**: 에이전트가 새 탭을 열어도 보고 있던 탭 포커스를 뺏지 않습니다. 참고로 `chrome-devtools-mcp`에서 `backgroundNewPages: true`가 켜져 있으면 `new_page` 툴 스키마에서 `background` 파라미터가 자동 제거되며 항상 백그라운드로 열립니다.
- **보안 범위**: 주력 브라우저에 직결하면 현재 로그인된 쿠키·세션을 공유하므로 신뢰할 수 있는 로컬 AI 클라이언트에서만 사용하세요. `price-hunter` 스킬은 장바구니·구매·계정 변경을 금지하는 **Read-Only** 가드레일을 따릅니다.
- **지원 제외 브라우저**: Firefox·Safari 같은 비-Chromium 브라우저는 `DevToolsActivePort` 기반 CDP 연결을 지원하지 않습니다.

---

## 테스트

무의존성 Node 내장 테스트 러너로 셋업·진단 스크립트를 검증할 수 있습니다:

```bash
node --test
```

## 저장소 구조

```text
price-hunter/
├── plugin.json                                     # Antigravity 플러그인 매니페스트
├── assets/logo.svg                                 # 플러그인 아이콘
├── skills/price-hunter/
│   ├── SKILL.md                                    # Price Hunter 스킬 본문
│   └── references/user-profile.example.md          # 선택: 개인 카드·멤버십 프로필 예시
├── scripts/
│   └── setup-browser-mcp.mjs                       # 크로스 플랫폼 자동 감지·설정·진단 CLI
├── templates/
│   ├── chrome-devtools-browser.example.json        # 브라우저 autoConnect 수동 설정 예시
│   └── mcp_config.example.json                     # Antigravity mcp_config.json 예시
└── tests/
    └── setup-browser-mcp.test.mjs                  # 동작·크로스플랫폼 파서 회귀 테스트
```

## 라이선스

[MIT](./LICENSE)
