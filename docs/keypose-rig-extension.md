# 키포즈 기반 파츠리깅 확장 가이드 (뱀파이어 Walk · 마파헌치 Attack 기준)

기존 [pixel-sprite-rig-workflow.md](./pixel-sprite-rig-workflow.md)가 **단일 시안 1장**으로 Idle/Walk/Attack을 만드는 기본 파이프라인이라면, 큰 동세(보폭 교차·돌진 정권 등)는 **동작별 키포즈를 추가 양자화한 뒤 파츠리깅으로 사이동작을 보간**합니다.

## 1. 워크스페이스 내 스크립트 위치
| 스크립트 | 역할 | 출력 위치 |
|---|---|---|
| `scripts/quantize-keypose.mjs` | AI 원화(원본 PNG 또는 BGR raw) → 외곽 BFS 배경 제거 → 중앙 60% 샘플링·루미넌스 가중 `vampirePalette` 양자화 | `_preview/vampire-rig/*-rows.json`, `_preview/vampire-rig/*-check.png` |
| `scripts/check-rig-parts.mjs` | [src/art/vampire-rig.ts](../src/art/vampire-rig.ts)의 `walkKeyRig`, `keyRig` 분할 결과(오버레이 + 파츠별 단독 썸네일) PNG 생성 | `_preview/vampire-rig/vamp-walk-partmap.png`, `_preview/vampire-rig/vamp-keypose-partmap.png` |
| `scripts/verify-vampire-rig.mjs` | ① `Idle F1 === 0 diff` 회귀 검사<br>② Walk/Attack/FX 시트 PNG 및 GIF89a 생성<br>③ `_preview/vampire-rig/vampire-rig-viewer.html` VM 21F/7F 패리티 `0 diff` 검증 | `_preview/vampire-rig/vamp-*.png`, `_preview/vampire-rig/vampire-*.gif` |
| `scripts/pixel-io.mjs` | 공용 PNG/GIF89a 인코더 및 색상 정규화 모듈 | - |

> 임시 검수 파일(시트 PNG, GIF, 프리뷰 HTML)은 모두 [`_preview/vampire-rig/`](../_preview/vampire-rig)에 저장되므로 검수 후 폴더째 삭제해도 소스에 영향이 없습니다.

## 2. 표준 실행 순서
```powershell
# 1) (새 키포즈 원화 추가 시) 원화를 기준 팔레트로 양자화
node --experimental-strip-types scripts/quantize-keypose.mjs --raw _preview/vampire-rig/source/walk-source.png --w 1024 --h 1024 --target-h 100 --out walk-keypose

# 2) 파츠 분할 결과 PNG 생성 및 육안 검수 (다리·망토·날개 경계 침범 확인)
node --experimental-strip-types scripts/check-rig-parts.mjs

# 3) 0-diff 원본·뷰어 패리티 검증 + 전체 시트/FX/GIF 출력
node --experimental-strip-types scripts/verify-vampire-rig.mjs

# 4) 타입 체크 & 번들 빌드
npx tsc --noEmit
npx vite build
```

## 3. 실전 체크포인트 (재발 방지 규칙)
1. **이펙트(FX)는 본체 시트에서 분리한다**: [src/art/vampire-rig.ts](../src/art/vampire-rig.ts)의 `vampireRig` `attack`은 순수 캐릭터 프레임만 생성하고, 잔상·V-콘·스피드라인·지면 파편은 `vampireAttackFxPoses` 및 [src/scenes/battle-scene.ts](../src/scenes/battle-scene.ts)로 분리합니다.
2. **회전/변형 시 1px 외곽선 보전(`preserveOutline: true`)**: [src/art/rig.ts](../src/art/rig.ts)에서 `4×4` 서브샘플 경계에 `outline` 우선권을 주고 변형 프레임 바깥 1px 빈틈 마감 + 고립 점 정리를 수행합니다(`orb` 등 발광 파트는 `skipSeal`로 제외).
3. **얼굴·상체 1°~2° 미세 회전 금지**: `Walk`에서 `head`/`body`에 1°~2° 회전을 넣으면 눈·송곳니·코르셋 금장이 깨지므로 위치 이동/스케일로만 무게감을 표현합니다.
4. **망토·날개 피벗 & 뒷면 그림자 채움**: `capeBack`은 어깨/깃 피벗, `wingBack`은 날개 뿌리에 두어 한 덩어리로 회전시키고, 팔 뒤 `capeBack` 채움은 `darkPlum` 그림자 톤으로 채워 팔 스윙 시 등 뒤에 원색 사각형이 돌출되지 않게 합니다.
5. **다리 ↔ 중앙 망토 분리 검증**: `check-rig-parts.mjs` 결과에서 치마 아래 중앙 망토 자락이나 부츠 1px 끝이 `legFront`/`legBack`에 딸려 들어가 있지 않은지 반드시 이미지로 확인합니다.
