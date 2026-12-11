
## 2026-12-03 — 타이틀 메인화면 모티브 기반 전면 개편 (`/ncai-h`)

### 목적
- 사용자 제공 `WE ARE LEGION` 픽셀 아트 시안을 모티브로 웹 MVP(`640x360`, Phaser 3.90 + Vite 8 + TypeScript 5.9)의 타이틀 메인화면을 시각적·구조적으로 개편.
- 전투 로직(`src/game/*`), 전투 HUD(`#battle-ui`), 기존 파츠 리그(`src/art/*-rig.ts`)는 비파괴 원칙에 따라 변경하지 않음.

### 변경된 파일
- **신규** `src/art/title-art.ts`: 타이틀 전용 픽셀 아트 모듈
  - `paintTitleBackground`: 12단계 2x2 Bayer 디더링 석양 하늘, 입체 적란운, 원경 산맥, 노을빛 성채·황금 성문·붉은 금십자 군기, 평원, 좌측 상단 절벽
  - `paintTitleParapet`: 붉은 천 목재 방벽 및 펄럭이는 금십자 군기(마녀 앞 / 마왕 뒤 레이어)
  - `paintTitleLedge`: 노을빛 테두리가 들어간 계단식 바위 언덕과 마왕 석재 옥좌
  - `paintTitleForeground`: 하단 중앙~우측 창병 군단 실루엣 + 4모서리 필리그리 황금 픽셀 아트 액자
  - `buildDemonLordCanvas`: 은발·쌍뿔·황금 왕관·고딕 드레스 마왕 2프레임 픽셀 스프라이트
  - `buildTitleEmblemCanvas`: 박쥐 날개·황금 3지창 왕관·붉은 해골 문장 + 커스텀 세리프 픽셀 타이포그래피(`WE ARE LEGION`)
  - `buildMenuButtonUrls`: 육각 뾰족 끝 RPG 픽셀 메뉴 버튼 텍스처(`primary`, `primaryHover`, `secondary`)
- **수정** `src/art/library.ts`: `title-art.ts` 텍스처(`bg-title`, `title-parapet`, `title-ledge`, `title-fg`, `title-emblem`, `title-demon-lord`) 및 `menuButtons` 등록
- **수정** `src/scenes/title-scene.ts`: 깊이 기반 레이어링(성채 깃발 펄럭임, 원경·중경 인간 병력 진군, 마왕 센터피스 + 기존 게임 몬스터 6종 배치, 석양 불티 입자, 로고 미세 부유, `prefers-reduced-motion` 대응)
- **수정** `index.html`, `src/ui/screens.ts`, `src/style.css`: 접근성용 `.sr-only` `<h1>` 유지, 픽셀 아트 육각 RPG 버튼 스타일 적용 및 키보드/포커스/모션 감소 대응

### 검증 결과 (Evidence Ladder: `ENGINE_EDITOR/PLAY/BUILD`)
- `tsc --noEmit -p .`: **PASS** (에러 0)
- `vite build`: **PASS** (`dist/` 번들 271ms 빌드 성공)
- `node scripts/sim-check.ts`: **PASS** (전투 시뮬레이션 무회귀 확인)
- 브라우저 런타임 검증 (`http://localhost:5173`, `1280x720`): **PASS**
  - 타이틀 화면 시각 점검 및 1차 보정(로고 직사각 배경 제거, 방벽 하단선 연장, 마왕 실루엣 보강, 인간 병력과 Start 버튼 간격 분리, 전경 창병 실루엣 정렬) 후 2차 캡처 확인 완료
  - `Start` 클릭 → `#battle-ui` 전투 씬 정상 진입 및 콘솔/네트워크 에러 0건 확인

### 롤백 방법
- 수정 파일 복원: `git checkout -- index.html src/style.css src/art/library.ts src/scenes/title-scene.ts src/ui/screens.ts`
- 신규 파일 제거: `Remove-Item src/art/title-art.ts`

## 2026-12-03 (업데이트 2) — 원본 이미지 직접 적용 + 조작 가능 RPG 메뉴 + 플래시 스타일 다단계 인트로

### 사용자 요청 반영
1. 제공된 원본 이미지(`1024x576`, 16:9)를 메인화면으로 직접 표시 (`src/assets/title-screen.jpg` 원본 보존).
2. 4개 메뉴(`Start`, `Load`, `Options`, `Exit`)를 마우스 및 키보드(`↑`/`↓`/`W`/`S`/`Enter`/`Space`/`Esc`)로 모두 실제 조작 가능하게 구현:
   - `Start`: 전투 씬(`BattleScene`) 진입 (설정한 기본 배속 반영)
   - `Load`: `localStorage` 기반 최근 전투 기록 모달 표시
   - `Options`: 기본 전투 배속(`×1`/`×2`), 화면 모션 연출 토글, 조작키 안내 모달 (`localStorage` 영속화)
   - `Exit`: 종료 확인 모달 및 브라우저 탭 안내
3. 플래시 게임 스타일 다단계 인트로 & 상시 연출 구현:
   - 로고 분리(`src/assets/title-logo.png`), 로고·버튼 영역 정리된 배경(`src/assets/title-bg-clean.png`), 최상단 황금 액자(`src/assets/title-layer-frame.png`) 구성
   - 인트로 타임라인: 어둠 속 석양 하늘·성채 점등(`0.05s`) → 좌측 몬스터 군단 드러남(`0.25s`) → 우측 인간 진군 드러남(`0.45s`) → 로고 없이 대기 후 `WE ARE LEGION` 탄성 드롭인 + 노을 플래시(`1.05s`) → 4개 메뉴 버튼 우측 황금 액자 너머에서 순차 슬라이드인(`1.65s~2.01s`)
   - 상시 연출: 로고 부유/미세 기울기/대각선 황금 광택 스윕/클릭 탄성 바운스, 활성 버튼 돌출·광택 스윕·화살표 바운스, 석양 불티 파티클, 인트로 도중 배경 클릭 스킵 지원

### 검증 결과 (`ENGINE_EDITOR/PLAY/BUILD`)
- `tsc --noEmit -p .`: **PASS**
- `vite build`: **PASS** (`272ms`, `title-bg-clean`, `title-logo`, `title-layer-frame` 번들 포함)
- 브라우저 라이브 검증 (`http://localhost:5173`, `1280x720`): **PASS**
  - 인트로 초반(로고/메뉴 미표시 상태의 배경 순차 등장) 및 완료 상태(2.6초 후 로고 부유 + 4개 버튼 정밀 정렬) 시각 확인
  - 키보드 `ArrowDown`×2 → `Enter`로 `Options` 모달 열기 및 `Escape` 닫기 정상 동작 확인
  - `Start` 클릭 → 전투 씬 정상 진입, 콘솔/네트워크 에러 0건

## 2026-12-03 (업데이트 3) — 양 진영 드로어 인트로 + 좌우 신축 로고 + 좌측 드로어 메뉴

- **배경 드로어 인트로** (`index.html`, `src/style.css`, `src/ui/screens.ts`):
  - 1단계(`0.08s~0.80s`): 우측 인간 진영(`.drawer-right`, 대각선 `47%→57%`)이 오른쪽 황금 액자 너머에서 슬라이드 인
  - 2단계(`0.52s~1.24s`): 좌측 몬스터 진영(`.drawer-left`, 대각선 `47.25%→57.25%`)이 왼쪽에서 슬라이드 인하여 이음새 없이 합체
- **로고 좌우 신축** (`logo-stretch-in`, `logo-stretch-x`): 상하 흔들림 제거, `scaleX(0.972 ↔ 1.046)` 좌우 호흡 + 대각선 광택 스윕 유지
- **메뉴 좌측 드로어 등장** (`menu-drawer-from-left`, `1.75s~2.14s`): `Start`→`Load`→`Options`→`Exit`가 마지막으로 좌측에서 우측으로 순차 펼쳐지며 등장
- **검증**: `tsc --noEmit` + `vite build` (`267ms`) PASS, 라이브 브라우저(`http://localhost:5173`, `1280×720`) 중간 프레임(우측 안착 + 좌측 슬라이드 중) 및 완료 프레임(무이음새·로고 좌우 폭 변화 `516.38px→527.94px`·에러 0건) 확인 PASS

## 2026-12-03 (업데이트 4) — 5단 투명 셀 레이어 완전 분할 + 몬스터 진영 임프 교체

### 셀 레이어 제작 및 합성 (이미지 잘림 현상 완전 제거)
- **셀 1 — 배경 (`src/assets/title-cel-bg.png`)**: 캐릭터·성채·로고·UI가 전혀 없는 순수 석양 하늘·구름·평원 16:9 이미지 별도 생성 및 배치 (`0.00s~0.60s` 페이드 인으로 화면 전체를 먼저 채움)
- **셀 2 — 인간 진영 (`src/assets/title-cel-humans.png`)**: 성채·행군 기사단만 `#00FF00` 크로마키로 별도 생성 → 알파 추출·그린 디스필·하단 잘린 실루엣 정리 후 배경 셀 위에서 우측 드로어 등장 (`0.18s~0.92s`)
- **셀 3 — 몬스터 진영 + 임프 교체 (`src/assets/title-cel-monsters.png`)**: 분홍 동물 자리에 프로젝트 시안(`imp-mage-placeholder.png`) 기반 **분홍 머리·뿔·보라 보주 지팡이 임프**로 다시 그려 `#00FF00` 크로마키 생성 → 알파 추출·그린 디스필 후 좌측 드로어 등장 (`0.58s~1.32s`)
- **셀 4 — 로고 (`src/assets/title-logo.png`)**: 크로마키에서 정밀 분리, 상하 흔들림 없이 `1.22s`에 좌우 신축 등장 후 `scaleX(0.972 ↔ 1.046)` 좌우 호흡 + 대각선 황금 광택 스윕
- **셀 5 — 로비 메뉴 & 황금 액자 (`src/assets/title-layer-frame.png`)**: `Start`→`Load`→`Options`→`Exit` 마지막 좌측 드로어 등장 (`1.78s~2.17s`), 마우스·키보드 조작 완비

### 검증 결과 (`ENGINE_EDITOR/PLAY/BUILD`)
- `tsc --noEmit` & `vite build`: **PASS** (`281ms`, 5개 셀 PNG 정상 번들)
- 라이브 브라우저(`http://localhost:5173`, `1280×720`): **PASS**
  - 인트로 중간 프레임에서 잘림/검은 틈 없는 순수 석양 배경 위로 인간 진영 셀이 미끄러져 들어오는 것 확인
  - 완료 프레임에서 임프 교체·성채/기사단 지평선 정합·로고 좌우 신축(`499.4px ↔ 532.4px`)·4개 버튼 및 에러 0건 확인

## 2026-12-03 (업데이트 5) — 인간 병력 우측(옵션 UI 방향) 재배치 + 임프 깔끔 제거

- **인간 진영 셀 (`src/assets/title-cel-humans.png`)**: 좌측 몬스터 영역까지 넘어와 가려지던 병사들을 제거하고, 온전한 기사 스프라이트를 우측 성문·옵션 UI 방향(`x = 700..945`)으로 재배치했으며 좌측 절단 방패 조각까지 정리 완료
- **몬스터 진영 셀 (`src/assets/title-cel-monsters.png`)**: 화풍이 튀던 임프를 완전히 제거하고, 마왕 다리·붉은 방벽·노을빛 절벽 능선·창병 실루엣을 원본 화풍으로 깔끔하게 복원
- **검증**: `tsc --noEmit` & `vite build` (`306ms`) PASS, 라이브 브라우저(`http://localhost:5173`, `1280×720`) 중간·완료 프레임 및 콘솔/네트워크 에러 0건 확인 PASS

## 2026-12-03 (업데이트 6) — 마왕 뒷다리·부츠 완전 복원 + 인간 기사단 무잘림 재구성

- **마왕 다리 복원 (`src/assets/title-cel-monsters.png`)**: 허벅지 하이라이트 노치 및 `x=442` 직선 절단을 제거하고, 황금 발목 장식이 달린 어두운 스타킹 뒷다리와 부츠가 노을빛 절벽에 자연스럽게 닿도록 `2x2` 픽셀 화풍으로 복원
- **인간 기사단 무잘림 재구성 (`src/assets/title-cel-humans.png`)**: 투구·방패·창이 잘리지 않은 100% 온전한 단일 기사 스프라이트(`x=604..660, y=364..444`)를 추출해 성문 앞~옵션 UI 방향 대열 전체를 잘림 0건으로 재구성
- **검증**: `tsc --noEmit` & `vite build` (`322ms`) PASS, 라이브 브라우저(`http://localhost:5173`, `1280×720`) 최종 캡처에서 마왕 다리·무잘림 인간 기사단·콘솔/네트워크 에러 0건 확인 PASS

## 2026-12-03 (업데이트 7) — 전투 화면 전체 흔들림(카메라 셰이크) 제거

- **수정** `src/scenes/battle-scene.ts`:
  - `showImpact` 내 `this.cameras.main.shake(90, 0.0035)` 제거 및 `lastShakeAt` → `lastHitStopAt` 정리
  - 히트스톱(`hitStopUntil`), 피격 섬광·스쿼시/스트레치·넉백·투사체 궤적·파티클·데미지 숫자·기지 피격 흔들림 등 나머지 게임 주스는 그대로 유지
- **검증**: `tsc --noEmit` & `vite build` PASS

## 2026-12-03 (업데이트 8) — 몬스터·인간 기지 스프라이트 전면 개편

### 구현 내용
- **신규** `src/art/bases.ts` (`BASE_DRAW_SCALE = 0.5`, `156×304` 고해상도 2배 도트 밀도):
  - `drawHumanBaseArt()`: 타이틀 메뉴 뒤 성채를 모티브로, 노을빛 사암 외성벽·황금빛 아치 성문·쌍둥이 문루와 붉은 금십자 군기·중앙 황금 성채 본관·푸른 슬레이트 원뿔 지붕 첨탑군·보초 기사까지 구현
  - `drawMonsterBaseArt()`: 사용자 제공 고딕 대성당 이미지를 모티브로, 어두운 슬레이트 석재 대성당 본관·트레이서리 장미/첨두 아치 스테인드글라스 창·쌍둥이/피나클 첨탑·측랑·주황 안광의 가고일 석상과 아치 돌다리·기저부 흩어지는 안개·상공 까마귀/박쥐 떼를 구현
- **수정** `src/art/library.ts`, `src/scenes/battle-scene.ts`: `base-monster`, `base-human` 텍스처를 신규 고해상도 스프라이트로 교체하고 `BASE_DRAW_SCALE (0.5)` 적용

### 검증 결과 (`ENGINE_EDITOR/PLAY/BUILD`)
- `tsc --noEmit` & `vite build`: **PASS**
- 라이브 브라우저(`http://localhost:5173`, `1280×720`): **PASS** (전투 씬 좌·우 기지 렌더링, 유닛 소환, 콘솔/네트워크 에러 0건 확인)

## 2026-12-03 (업데이트 9) — 전투 배경 실루엣 성 몬스터 기지 측으로 이동

- **수정** `src/art/sprites.ts` (`paintBattleBackground`): 원경 실루엣 성(`paintCastleSilhouette`)의 X 좌표를 우측(`360`)에서 몬스터 기지 측인 좌측(`42`)으로 이동
- **검증**: `tsc --noEmit` & `vite build` PASS, 라이브 브라우저 전투 화면 확인

## 2026-12-03 (업데이트 10) — 양 진영 기지와 자연스럽게 이어지는 원경 성채·성벽 배경

- **수정** `src/art/sprites.ts` (`paintMonsterHinterland`, `paintHumanHinterland`, `paintBattleBackground`):
  - **몬스터 측**: 고딕 대성당 기지 뒤에서 지평선(`y = 174`)으로 이어지는 고딕 회랑·후방 종탑·쌍둥이 피나클·은은한 첨두 아치 창문·계단식 외벽 추가
  - **인간 측**: 타이틀 화면의 성채처럼 인간 기지 뒤쪽에서 평원 방향으로 길게 뻗어 나가는 성벽·망루 3기·푸른 첨탑·붉은 금십자 군기 추가
- **검증**: `tsc --noEmit` & `vite build` PASS, 라이브 브라우저 전투 화면 확인

## 2026-12-11 — 로그라이트 생산비와 카드 밸런스 초안

- **요청 반영** — 생산당 비용을 슬라임 10, 고블린 30, 임프 40, 미믹 50으로 정리했다.
- **설계 제안** — 용병 6종의 비용·체력·공격 수치를 비교하고 마법 카드 5종의 비용과 효과 예시를 작성했다. 카드 수치는 시뮬레이션 전 초안이다.
- **자료** — docs/roguelite-design.md, docs/roguelite-intent.md.
- **검증 범위** — 생산비·초당 평균 지출과 카드 예산 산술을 현재 코드의 간격·가격과 대조한다. 새 경제 규칙의 전투 시뮬레이션과 플레이테스트는 추후 필요하다.

## 2026-12-11 — 진격의 가호 효과·카드 시안 수정

- **요청 반영** — 보호막 효과를 제거하고 생산 간격 20% 단축, 골드 획득량 50% 증가, 몬스터 이동속도 25% 증가로 재설계했다. 지속시간은 8초로 제안했다.
- **일러스트** — 방벽과 적 넉백을 제거하고 몬스터 증원, 금화 흐름, 전진 속도선이 보이도록 카드 시안을 수정했다.
- **수치 상태** — 효과 수치는 전투 검증 전 초안이다.
