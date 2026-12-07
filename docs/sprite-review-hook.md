# 스프라이트 제작 검수 훅

[전투 스프라이트 제작 기준의 파츠 분할과 메워 그리기 표준](sprite-production-standard.md#파츠-분할과-메워-그리기-표준)을 검수한 뒤, 사이동작 제작이나 내보내기 명령을 실행하는 선택형 훅이다.

## 검수 기록

작업자가 결과물을 열어 확인하고 실제로 확인한 내용을 기록한다. 네 항목마다 통과 표시, 메모, 결과 파일이 필요하다. 상대 경로는 검수 JSON이 있는 폴더 기준이다.

| 항목 | 결과 파일과 확인할 내용 |
| --- | --- |
| `parts` | 색상 파트맵. 원화의 보이는 픽셀이 빠짐없이 하나의 파츠에 속하고, 골반·벨트, 어깨·몸통, 장비·손 경계와 겹침 순서, 파츠 피벗과 무기 부착점이 의도와 맞는지 본다. |
| `underpaint` | 메우기 전후 독립 파츠 비교. 원래 음영을 잇고 안쪽 절단선과 바깥 실루엣의 외곽선이 올바르게 처리됐는지 본다. |
| `baseline` | 같은 방향·좌표·팔레트에서 기준 원화와 무변형 재합성을 비교한 결과. 원화와의 정확한 일치를 요구하는 작업은 `expectExact: true`와 측정한 `pixelDiff: 0`을 기록한다. 기준 원화를 의도적으로 바꿨다면 먼저 새 원화에 반영하고 그 원화와 비교한다. 픽셀 일치가 비교 목적이 아닌 경우는 `expectExact: false`로 표시하고 메모에 비교 방법을 적는다. |
| `keyPoses` | 가장 많이 가려지거나 드러나는 키포즈를 원본 배율과 전투 배율에서 비교한다. 다리 폭, 부츠, 어깨·몸통, 손, 옷자락 연결을 확인한다. 두 배율이 한 시트에 들어 있으면 같은 파일을 두 경로에 쓸 수 있다. |

```json
{
  "parts": {
    "passed": true,
    "evidence": "./partmap.png",
    "notes": "골반·벨트, 어깨·몸통, 장비·손의 경계와 겹침 순서를 확인했다."
  },
  "underpaint": {
    "passed": true,
    "evidence": "./parts-before-after.png",
    "notes": "어깨 뒤 몸통과 치마 뒤 허벅지에 음영이 이어지고 안쪽 절단선이 사라졌는지 확인했다."
  },
  "baseline": {
    "passed": true,
    "evidence": "./neutral-comparison.png",
    "notes": "기준 원화와 무변형 재합성을 같은 격자에서 비교했다.",
    "expectExact": true,
    "pixelDiff": 0
  },
  "keyPoses": {
    "passed": true,
    "evidence": "./key-poses-native.png",
    "battleEvidence": "./key-poses-battle.png",
    "notes": "교차 자세의 다리 폭과 부츠, 공격 자세의 어깨와 지지발, 옷자락 뿌리를 두 배율에서 확인했다."
  }
}
```

훅은 통과 표시와 메모, 비어 있지 않은 결과 파일, 기록된 픽셀 차이 조건을 검사한다. 픽셀 차이 측정과 도트·동작의 시각 검수는 작업자가 수행한다.

## 실행

```powershell
node scripts/sprite-review-hook.mjs path/to/review.json -- node path/to/render-frames.mjs
```

네 항목 중 하나라도 검수 기록이 빠지거나 실패하면 다음 명령을 실행하지 않는다. 다음 명령의 종료 코드를 전달하며, 기존 Git 커밋 훅과 독립적으로 동작한다. 이전 세 항목 형식의 기록을 다시 실행할 때는 `baseline`과 `keyPoses.battleEvidence`를 보완한다.
