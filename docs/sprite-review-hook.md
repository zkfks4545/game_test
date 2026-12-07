# 스프라이트 제작 검수 훅 시험

파츠 분할, 가려진 부분 채워그리기, 키포즈 대조를 모두 확인한 뒤 사이동작 제작이나 최종 내보내기를 실행하는 선택형 훅이다. 현재 Git 커밋 훅과 기존 제작 명령은 그대로 사용한다.

## 검수 기록

작업을 수행한 쪽이 아래 세 결과물을 직접 검수하고 기록한다. 실제로 확인한 내용과 증거 파일을 넣는다. 파일 경로는 JSON 위치 기준이며 절대 경로도 사용할 수 있다.

```json
{
  "parts": {
    "passed": true,
    "evidence": "./partmap.png",
    "notes": "앞뒤 다리, 골반, 옷자락 경계와 어깨·팔 분리를 확인했다."
  },
  "underpaint": {
    "passed": true,
    "evidence": "./filled-parts.png",
    "notes": "어깨를 돌렸을 때 드러나는 몸통과 앞다리에 가려진 뒷다리 안쪽을 확인했다."
  },
  "keyPoses": {
    "passed": true,
    "evidence": "./key-pose-comparison.png",
    "notes": "통상과 동작 키포즈를 같은 배율에서 놓고 얼굴·몸통 비율과 손·발 위치를 확인했다."
  }
}
```

위 내용은 형식 예시다. 실제 증거를 열고 확인한 경우에만 통과로 기록한다. 훅은 세 항목의 통과 표시와 검수 메모, 비어 있지 않은 파일의 존재를 확인한다. 영상이나 도트 품질 자체의 판정은 검수자의 몫이다.

## 실행

```powershell
node scripts/sprite-review-hook.mjs path/to/review.json -- node path/to/render-frames.mjs
```

세 항목 중 하나라도 빠지거나 실패하면 다음 명령은 실행되지 않는다. 다음 명령의 종료 코드도 그대로 전달된다. 시험을 끝낼 때는 호출에서 훅을 빼면 된다.
