# Fieldwalk — 답사 하루의 순서

지점 목록(이름, 위도, 경도, 체류 분)을 붙여넣으면 **가장 짧은 방문 순서**, 구간 거리·방위·이동 시간, **하루 단위 일정**과 현장용 도해를 만드는 정적 페이지입니다.
서버 없이 브라우저에서만 계산하고, 좌표는 어디로도 전송되지 않습니다.

- 라이브: <https://changgi.github.io/fieldwalk/>
- 영문판: <https://changgi.github.io/fieldwalk/?lang=en>
- 원본 자산: Claude 백업 세션 `3f952faa`의 도보 안내서 제작 코드(경로 좌표 누적거리·등장방형 도해·인쇄 페이지) — 2026-11-15
  → `deliverables/claude-export-full-audit-20261208/recovered/3f952faa/`

## 무엇을 계산하는가

| 단계 | 방법 |
| --- | --- |
| 읽기 | 「이름, 위도, 경도, 체류분」 — 쉼표·탭·파이프, 주석(#) 허용, 잘못된 줄은 이유와 줄 번호 |
| 거리 | haversine 대권거리 (R = 6371.0088km) |
| 방위 | 초기 방위 → 16방위(N·NNE·…) |
| 순서 | 최근접 이웃 + 2-opt (출발점 고정, 동점은 입력 순서 → 결정적) |
| 이동 시간 | 거리 × 우회계수 **1.35** ÷ 평균 속도 (도보 4.2 · 자전거 15 · 대중교통 18 · 승용차 28km/h) |
| 일정 | 하루 한도(기본 420분)를 넘기 직전에 날을 자름. 그날 첫 지점까지의 이동은 제외 |
| 도해 | 등장방형 투영, 1000×620 SVG, 축척·방위·격자 |

**계산하지 않는 것**: 도로 굴곡·정체·대중교통 시간표·휴관일·예약 시간. 순서를 정한 뒤 실제 개관 시간으로 다시 확인해야 합니다.

## 품질

| 검증 | 결과 |
| --- | --- |
| 단위 테스트 (vitest) | 41 passed |
| Playwright 실조작 | 28/28 |
| design-17 (KO·EN, 라이브) | 100.0 A+ · 게이트 4/4 |
| UI Craft strict (KO·EN) | 100.0 A+ (core 6/6 · ext 9/9 · gate 3/3) |
| check_i18n --strict | 12/12 · 영문 한글 비율 0.000 |
| 넘침 (1920 / 390) | 0 / 0 |
| 외부 CDN | 0 |

## 실행

```bash
npm test
python3 scripts/e2e_check.py --shots snapshots
python3 scripts/verify_all.py --tag local
python3 harness/check.py --with-e2e --with-audit
python3 -m http.server 8080 --bind 127.0.0.1
```

## 표본

`data/sample-seoul-ko.md`의 6곳은 공공기관이며 **좌표는 시연용 근사값**입니다. 실제 출입구와 다를 수 있습니다. 결과: 순서 6곳 · 직선 17.1km · 우회 23.1km · 이동 79분 · 체류 410분 · 2일.

MIT License · © 2026 송창기
