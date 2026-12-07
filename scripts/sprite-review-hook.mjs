import { spawnSync } from 'node:child_process'
import { readFileSync, statSync } from 'node:fs'
import { dirname, resolve } from 'node:path'

const required = {
  parts: '분할 파트맵',
  underpaint: '메우기 전후 독립 파츠 비교',
  baseline: '기준 자세 재합성',
  keyPoses: '원본 배율 동작 키포즈 재합성',
}

function hasEvidence(folder, file) {
  if (typeof file !== 'string' || !file.trim()) return false
  try {
    const stat = statSync(resolve(folder, file))
    return stat.isFile() && stat.size > 0
  } catch {
    return false
  }
}

function run(args) {
  const [recordFile, separator, command, ...commandArgs] = args
  if (!recordFile || separator !== '--' || !command) {
    console.error('사용법: node scripts/sprite-review-hook.mjs <검수기록.json> -- <실행파일> [인수...]')
    return 2
  }

  let record
  try {
    record = JSON.parse(readFileSync(recordFile, 'utf8').replace(/^\uFEFF/, ''))
  } catch (error) {
    console.error('검수 기록을 읽을 수 없습니다. ' + error.message)
    return 2
  }

  const folder = dirname(resolve(recordFile))
  const issues = []
  for (const [key, name] of Object.entries(required)) {
    const entry = record?.[key]
    if (entry?.passed !== true) issues.push(name + ' 검수 통과 기록이 필요합니다.')
    if (typeof entry?.notes !== 'string' || !entry.notes.trim()) {
      issues.push(name + ' 검수 결과를 적어야 합니다.')
    }
    if (!hasEvidence(folder, entry?.evidence)) issues.push(name + ' 결과 파일을 찾을 수 없습니다.')
  }

  const baseline = record?.baseline
  if (typeof baseline?.expectExact !== 'boolean') {
    issues.push('기준 자세에서 정확한 픽셀 일치를 요구하는지 expectExact에 표시해야 합니다.')
  } else if (baseline.expectExact && baseline.pixelDiff !== 0) {
    issues.push('기준 자세가 원화와 일치해야 하는 작업은 측정한 픽셀 차이 0을 기록해야 합니다.')
  }
  if (!hasEvidence(folder, record?.keyPoses?.battleEvidence)) {
    issues.push('전투 배율 동작 키포즈 결과 파일을 찾을 수 없습니다.')
  }

  if (issues.length) {
    console.error('스프라이트 검수 미완료')
    for (const issue of issues) console.error('- ' + issue)
    return 1
  }

  console.log('분할·메워 그리기·기준 자세·키포즈 검수 통과. 다음 단계를 실행합니다.')
  const result = spawnSync(command, commandArgs, { stdio: 'inherit' })
  if (result.error) console.error(result.error.message)
  if (result.signal) console.error('다음 단계가 ' + result.signal + ' 신호로 종료됐습니다.')
  return result.status ?? 1
}

process.exitCode = run(process.argv.slice(2))
