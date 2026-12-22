// 작업 시작·완료 전 Git 상태 검사 (AGENTS.md "Git 협업 규칙").
// 원격에 접근하지 못하면 최신이라고 가정하지 않고 실패한다.
//
//   node scripts/git-work.mjs start <브랜치>                  최신 origin/main 에서 새 작업 브랜치를 만든다
//   node scripts/git-work.mjs start <브랜치> --worktree <경로>  같은 일을 별도 작업 공간(git worktree)에 한다
//   node scripts/git-work.mjs start <브랜치> --new             지금 브랜치에 병합 안 된 작업이 있어도 새 브랜치를 만든다
//                                                             (이어지는 작업이면 쓰지 말고 지금 브랜치에 커밋을 쌓는다)
//   node scripts/git-work.mjs check                           지금 브랜치에서 작업을 이어가도 되는지 검사한다
//                                                             (작업 시작 시, 작업 완료·push 전에 실행)
import { execFileSync } from 'node:child_process'

const MAIN = 'main'
const REMOTE = 'origin'

function git(args, opts = {}) {
  return execFileSync('git', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], ...opts }).trim()
}
function fail(msg) {
  console.error(`✖ ${msg}`)
  process.exit(1)
}
function ok(msg) {
  console.log(`✔ ${msg}`)
}

function fetchRemote() {
  try {
    git(['fetch', REMOTE, '--prune'])
  } catch (e) {
    fail(`git fetch ${REMOTE} 실패: 원격 저장소에 접근할 수 없어 최신 상태를 확인하지 못했습니다. 최신이라고 가정하지 말고 네트워크·인증을 확인하세요.\n  ${String(e.stderr || e.message).trim()}`)
  }
  ok(`${REMOTE} 최신 상태를 받았습니다.`)
}

function dirtyFiles() {
  const out = execFileSync('git', ['status', '--porcelain'], { encoding: 'utf8' }).trimEnd()
  return out ? out.split('\n') : []
}

function currentBranch() {
  try {
    return git(['symbolic-ref', '--short', '-q', 'HEAD'])
  } catch {
    return ''
  }
}

function aheadBehind(a, b) {
  const [ahead, behind] = git(['rev-list', '--left-right', '--count', `${a}...${b}`]).split(/\s+/).map(Number)
  return { ahead, behind }
}

function branchExists(ref) {
  try {
    git(['rev-parse', '--verify', '--quiet', ref])
    return true
  } catch {
    return false
  }
}

function start(name, worktreePath, forceNew) {
  if (!name) fail('브랜치 이름을 주세요. 예: node scripts/git-work.mjs start feat/new-unit')
  if (name === MAIN) fail('main 에서는 작업하지 않습니다. 작업 브랜치 이름을 주세요.')
  fetchRemote()
  if (branchExists(`refs/heads/${name}`) || branchExists(`refs/remotes/${REMOTE}/${name}`)) {
    fail(`브랜치 ${name} 가 이미 있습니다. 이어서 작업하려면 그 브랜치로 옮긴 뒤 'check' 를 실행하세요.`)
  }
  const base = `${REMOTE}/${MAIN}`
  if (worktreePath) {
    git(['worktree', 'add', '-b', name, worktreePath, base])
    ok(`${base} 에서 ${name} 브랜치를 만들고 작업 공간 ${worktreePath} 에 열었습니다.`)
    console.log('  다른 에이전트와 겹치지 않도록 이 경로에서만 작업하세요.')
    return
  }
  // 같은 흐름의 연속 작업은 한 브랜치에 카테고리별 커밋으로 쌓는다 (AGENTS.md). 습관적으로 브랜치를 늘리지 않게 막는다.
  const current = currentBranch()
  if (!forceNew && current && current !== MAIN) {
    // git cherry: main 에 같은 내용으로 들어간 커밋(병합·체리픽된 것)은 빼고 센다
    const ahead = git(['cherry', base, 'HEAD']).split('\n').filter((l) => l.startsWith('+')).length
    if (ahead > 0) {
      fail(`지금 브랜치 ${current} 에 ${base} 에 병합되지 않은 커밋이 ${ahead}개 있습니다.\n  이어지는 작업이면 새 브랜치를 만들지 말고 이 브랜치에 카테고리별 커밋으로 쌓으세요 (PR 은 한 번에).\n  끝나는 시점이 다른 별개 작업이라 꼭 나눠야 하면 --new 를 붙이세요.`)
    }
  }
  const dirty = dirtyFiles()
  if (dirty.length) {
    fail(`커밋하지 않은 변경이 있어 브랜치를 바꿀 수 없습니다. 누구 변경인지 확인하고, 임의로 버리지 마세요.\n  ${dirty.join('\n  ')}\n  지금 변경을 건드리지 않으려면 --worktree <경로> 로 별도 작업 공간을 만드세요.`)
  }
  git(['switch', '-c', name, '--no-track', base])
  ok(`${base} 에서 ${name} 브랜치를 만들어 옮겼습니다.`)
}

function check() {
  fetchRemote()
  const branch = currentBranch()
  if (!branch) fail('브랜치가 아닌 커밋(detached HEAD)에 있습니다. 작업 브랜치로 옮기세요.')
  if (branch === MAIN) fail('main 브랜치에 있습니다. node scripts/git-work.mjs start <브랜치> 로 작업 브랜치를 만드세요.')
  ok(`작업 브랜치: ${branch}`)

  const base = `${REMOTE}/${MAIN}`
  const { behind } = aheadBehind('HEAD', base)
  if (behind > 0) {
    fail(`${base} 보다 ${behind}커밋 뒤처져 있습니다. 이 브랜치에서 ${base} 를 합친 뒤(git merge ${base}) 충돌을 양쪽 목적을 살려 해결하세요.`)
  }
  ok(`${base} 의 최신 커밋을 모두 포함합니다.`)

  if (branchExists(`refs/remotes/${REMOTE}/${branch}`)) {
    const { behind: remoteBehind } = aheadBehind('HEAD', `${REMOTE}/${branch}`)
    if (remoteBehind > 0) fail(`원격 ${REMOTE}/${branch} 에 내가 없는 커밋이 ${remoteBehind}개 있습니다. 다른 에이전트가 같은 브랜치를 쓰는지 확인하세요.`)
    ok(`원격 ${REMOTE}/${branch} 와 어긋나지 않습니다.`)
  }

  const dirty = dirtyFiles()
  if (dirty.length) console.log(`! 커밋하지 않은 변경 ${dirty.length}개: 이번 작업과 무관한 것은 건드리지 마세요.\n  ${dirty.join('\n  ')}`)
}

const [cmd, ...rest] = process.argv.slice(2)
try {
  git(['rev-parse', '--git-dir'])
} catch {
  fail('Git 저장소 안에서 실행하세요.')
}
if (cmd === 'start') {
  const wt = rest.indexOf('--worktree')
  start(rest[0], wt >= 0 ? rest[wt + 1] : undefined, rest.includes('--new'))
} else if (cmd === 'check') {
  check()
} else {
  console.log('사용법: node scripts/git-work.mjs start <브랜치> [--worktree <경로>] [--new] | check')
  process.exit(cmd ? 1 : 0)
}
