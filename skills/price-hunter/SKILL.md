---
name: price-hunter
description: >-
  디시 실사용 정찰·5대 쇼핑몰 탐색과 chrome-devtools MCP 실시간 옵션·품절 감사를 결합한 최저가 검색 스킬. "최저가", "가격 비교", "가성비 추천", "어디가 제일 싸" 요청 시 사용.
---

# Price Hunter (v1.5.1)

**Stage 1** 웹 정찰(규모에 따라 `search_web` 병렬 또는 `/swarm`) → **Stage 2** `chrome-devtools` MCP 실시간 감사 → **Stage 3** 국내 정발·해외직구 분리 보고.

> 브라우저 연결 장애 시 사용 중인 Chromium 144+ 브라우저(Edge·Chrome·Brave 등) 실행 상태와 `edge://inspect/#remote-debugging` 또는 `chrome://inspect/#remote-debugging` 활성화·허용 팝업 승인 여부를 확인합니다. (진단: `node ~/.gemini/config/plugins/price-hunter/scripts/setup-browser-mcp.mjs --doctor`)

## Guardrails
1. **브라우저 운용 (주력 브라우저 직결 안전 수칙)**:
   - 실시간 검증은 `chrome-devtools` MCP(`ServerName: "chrome-devtools"`)의 새 탭(`new_page`)에서 수행합니다.
   - `backgroundNewPages: true` 설정이 켜진 경우 `new_page`는 자동으로 백그라운드에서 열리며 `background` 인자가 스키마에서 제거되므로 `background` 파라미터를 넘기지 않습니다.
   - 사용자가 열어둔 기존 탭을 덮어쓰거나 닫지 않으며, 검증이 끝난 임시 탭만 `close_page`로 정리합니다.
   - `/swarm` 사용 시 워커는 `search_web` 전용으로 두고 브라우저 검증은 코디네이터가 단독 수행합니다.
2. **가볍고 안전한 조회 (Read-Only)**:
   - 스냅샷(`take_snapshot`)과 기본 이동·클릭을 우선 사용합니다(필요 시 `evaluate_script` 보조 가능).
   - 장바구니 담기·구매·결제·쿠폰 발급·계정 설정 변경은 절대 수행하지 않습니다.
3. **Zero Bypass**:
   - CAPTCHA·슬라이더·보안문자·로봇확인·로그인 벽·WAF `403` 발생 시 우회 시도 없이 즉시 중단·기록 후 다음 채널로 넘어갑니다.
4. **분리 & 하이퍼링크 & 출처 익명화**:
   - **국내 정발** vs **해외직구**를 단일 순위로 혼합하지 않습니다.
   - 모든 상품 URL은 `[상품명 - 판매처](https://...)` 마크다운 하이퍼링크로 표기합니다.
   - 커뮤니티 후기 요약 시 작성자 닉네임·아이디·개인 식별 정보는 포함하지 않습니다.

## Stage 1. 사전 정찰 (`search_web` 병렬 또는 `/swarm`)
- **경량 조회(단일 모델 빠른 확인)**: 메인 에이전트가 `search_web` 병렬 호출로 네이버·다나와·쿠팡·11번가(+알리) 후보를 빠르게 추린 뒤 Stage 2로 넘어갑니다.
- **정밀 비교 / 추천+최저가(`/swarm`)**: 디시 여론 분석과 5대 채널 전수 탐색이 모두 필요할 때 `swarm`으로 병렬 정찰합니다(단, `swarm`을 사용할 수 없는 환경이면 `search_web` 병렬 호출로 동일하게 수집).
  - **Mode A (모델 지정)**: `naver-hunter`, `danawa-hunter`, `coupang-hunter`, `st11-hunter`(+ 직구 시 `ali-hunter`) 스폰.
  - **Mode B (추천+최저가)**: `dc-scout` + 쇼핑 스카우트 동시 스폰(쇼핑 스카우트는 `dc-scout` `[done]` 전까지 대기).
    - `dc-scout`: `gall.dcinside.com` 공지·개념글·최근 실사용 여론에서 바이럴·QC 불량·AS 지뢰 배제 → **Top 1–2**·모델코드·권장 옵션·적정 시세 확정 후 쇼핑 스카우트 기상.
  - **채널별 수집 포인트**:
    - `naver`: 공식 스토어 직링크, 가격비교 카탈로그, 정발/직구 시세, 액세서리 미끼.
    - `danawa`: 옵션별 `pcode`·`prod.danawa.com` 직링크, 정식유통 vs 해외구매 시세.
    - `coupang`: `/vp/products/...` 후보, 로켓배송·로켓직구·판매자배송 여부.
    - `st11`: `11st.co.kr/products/...` 본품, 슈팅배송/정발 vs 글로벌 직구.
    - `ali`(선택): `site:ko.aliexpress.com/item`·커뮤니티 실구매가, KRW+배송비($150 이하 면세), 5–14일.
  - 수집 완료 후 스웜 워커 종료 뒤 Stage 2 진입.

## Stage 2. `chrome-devtools` MCP 실시간 감사
Stage 1 유력 **상위 2–3개 URL**과 **쿠팡 직접 검색**을 `new_page` 1탭에서 순차 검증한 뒤, 검증이 끝나면 해당 임시 탭만 닫습니다.

- **네이버**: Referer 없이 `search.shopping.naver.com` 직행보다 `https://www.naver.com` 자연 검색→쇼핑(`배송비포함` ON) 또는 공식 `brand.naver.com`/`smartstore.naver.com` 진입이 안정적입니다. 상위 1–2곳 **옵션 드롭다운**으로 추가금·품절·무조건부 실결제가를 확증합니다.
- **다나와**: `https://prod.danawa.com/info/?pcode=<pcode>&deliveryYN=Y`(없으면 `https://search.danawa.com/?k1=<검색어>`) → 최저가 외부 링크로 죽은 링크·조건부 쿠폰·옵션 추가금 확인.
- **11번가**: `11st.co.kr/products/...` → 정발 vs 직구, 옵션 추가금·배송비 포함 무조건부 실결제가 확인.
- **쿠팡 (직접 검색 + 상세 옵션 검증)**: Stage 1 `search_web`에서 쿠팡 결과가 누락·부실하더라도 반드시 `https://www.coupang.com/np/search?q=<검색어>`를 직접 열어 **오가닉(`sourceType=search`)** 후보를 추출합니다(사이드바 최근 본 상품 `recently_viewed_widget`과 광고 `srp_product_ads` 제외). 주력 브라우저 `autoConnect` 환경에서는 유력 **상위 1–2개 상세(`/vp/products/...`)**까지 진입해 옵션별 가격·쿠폰할인·품절·배송유형(로켓배송/로켓직구/판매자배송)·단위당 단가를 확증합니다. (WAF `403`·CAPTCHA 발생 시 우회 없이 즉시 중단하고 검색 목록 데이터로 폴백)
- **알리익스프레스(선택)**: Stage 1 데이터 우선; 실시간 확인 중 CAPTCHA·로그인 발생 시 즉시 중단하고 Stage 1 결과로 보고.

## Stage 3. 최종 보고 양식
1. **(추천 시) 디시 실사용 여론**: 비바이럴 추천 근거(장단점)·권장 옵션·주의사항(작성자 익명화).
2. **국내 정발 TOP 3–4**: 전파인증·국내 AS 보장 매물을 **무조건부 총액(상품가+배송비)** 오름차순 정렬.
3. **해외직구 별도 비교**: 알리·로켓직구·글로벌 셀러 KRW+배송비 총액, 배송기간, $150 면세·개인통관고유부호·영문 각인·AS 제한 명시.
4. **카드·멤버십 실체감가**:
   - 스킬 폴더에 로컬 [`references/user-profile.md`](./references/user-profile.md)가 있으면(또는 사용자가 프롬프트에 보유 카드·멤버십을 명시했으면) 해당 보유 수단 기준으로 실체감가를 계산하고 미보유 카드 할인은 하단 메모로 분리합니다.
   - 별도 프로필이 없으면 **무조건부 실결제 총액**으로 순위를 매기고, 주요 멤버십(쿠팡 와우·네이버플러스) 및 카드 즉시할인은 하단에 참고 메모로 분리 표기합니다.
5. **단위당 단가**: 묶음·용량 상품은 **1개당 / 100g당 / 100ml당** 실단가 + 소량 빠른배송 vs 대량 구매 1줄 비교.
6. **함정 요약**: 걸러낸 함정(옵션 추가금·품절/죽은 링크·하위 스펙/소모품 미끼·바이럴) 1–2줄 요약.
