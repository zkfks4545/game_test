import { spawnSync } from 'node:child_process'
import { readFileSync, statSync } from 'node:fs'
import { dirname, resolve } from 'node:path'

const required = {
  parts: '분할 파트맵',
  underpaint: '가려진 부분을 채워 그린 독립 파츠',
  keyPoses: '기준 원화와 동작별 키포즈 대조',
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

  if (issues.length) {
    console.error('스프라이트 검수 미완료')
    for (const issue of issues) console.error('- ' + issue)
    return 1
  }

  console.log('분할·채워그리기·키포즈 검수 통과. 다음 단계를 실행합니다.')
  const result = spawnSync(command, commandArgs, { stdio: 'inherit' })
  if (result.error) console.error(result.error.message)
  if (result.signal) console.error('다음 단계가 ' + result.signal + ' 신호로 종료됐습니다.')
  return result.status ?? 1
}

process.exitCode = run(process.argv.slice(2))
