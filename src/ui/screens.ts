// HTML 오버레이 화면 전환 (타이틀 / 전투 / 결과) 및 셀 레이어 플래시 타이틀 인트로·조작
import titleCelBgUrl from '../assets/title-cel-bg.png'
import titleCelHumansUrl from '../assets/title-cel-human-formation.png'
import titleCelMonstersUrl from '../assets/title-cel-monsters-restored.png'
import titleFrameUrl from '../assets/title-layer-frame.png'
import titleLogoUrl from '../assets/title-logo.png'
import { defaultDifficulty, difficulties, difficultyOrder } from '../game/data.ts'
import type { DifficultyId } from '../game/data.ts'

type ScreenId = 'title' | 'battle' | 'result'
type MenuAct = 'start' | 'load' | 'options' | 'exit'

export interface GameOptions {
  defaultSpeed: 1 | 2
  reducedMotion: boolean
  /** 마지막으로 고른 난이도. 새 전투를 시작할 때 기본 선택이 된다 */
  difficulty: DifficultyId
}

export interface BattleRecord {
  date: string
  victory: boolean
  timeText: string
  mercsHired: number
  killed: number
  /** 예: "2/3 수비대 요새 · 중간". 이전 기록에는 없다 */
  stageText?: string
}

const OPTIONS_KEY = 'we-are-legion.options.v1'
const RECORDS_KEY = 'we-are-legion.records.v1'

export function getGameOptions(): GameOptions {
  try {
    const raw = localStorage.getItem(OPTIONS_KEY)
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<GameOptions>
      return {
        defaultSpeed: parsed.defaultSpeed === 2 ? 2 : 1,
        reducedMotion: Boolean(parsed.reducedMotion),
        difficulty: parsed.difficulty && parsed.difficulty in difficulties ? parsed.difficulty : defaultDifficulty,
      }
    }
  } catch { /* ignore storage errors */ }
  return { defaultSpeed: 1, reducedMotion: false, difficulty: defaultDifficulty }
}

function saveGameOptions(opts: GameOptions) {
  try { localStorage.setItem(OPTIONS_KEY, JSON.stringify(opts)) } catch { /* ignore */ }
  document.documentElement.dataset.reducedMotion = opts.reducedMotion ? 'true' : 'false'
}

function getBattleRecords(): BattleRecord[] {
  try {
    const raw = localStorage.getItem(RECORDS_KEY)
    if (raw) {
      const parsed = JSON.parse(raw)
      if (Array.isArray(parsed)) return parsed.slice(0, 5)
    }
  } catch { /* ignore */ }
  return []
}

function pushBattleRecord(record: BattleRecord) {
  const next = [record, ...getBattleRecords()].slice(0, 5)
  try { localStorage.setItem(RECORDS_KEY, JSON.stringify(next)) } catch { /* ignore */ }
}

const roots = {
  title: document.querySelector<HTMLElement>('#title-ui')!,
  battle: document.querySelector<HTMLElement>('#battle-ui')!,
  result: document.querySelector<HTMLElement>('#result-ui')!,
}

// 5단 셀 레이어 연결 (배경 → 인간 진영 → 몬스터 진영(임프 포함) → 로고 → 황금 액자)
roots.title.querySelector<HTMLImageElement>('.cel-bg')!.src = titleCelBgUrl
roots.title.querySelector<HTMLImageElement>('.cel-humans')!.src = titleCelHumansUrl
roots.title.querySelector<HTMLImageElement>('.cel-monsters')!.src = titleCelMonstersUrl
const titleFrameImg = roots.title.querySelector<HTMLImageElement>('.title-frame')!
titleFrameImg.src = titleFrameUrl
const titleLogoImg = roots.title.querySelector<HTMLImageElement>('.title-logo')!
titleLogoImg.src = titleLogoUrl
const logoWrap = roots.title.querySelector<HTMLElement>('.title-logo-wrap')!
const logoSheen = roots.title.querySelector<HTMLElement>('.logo-sheen')!
logoSheen.style.setProperty('--logo-mask', `url("${titleLogoUrl}")`)

// 로고 클릭 시 플래시 젤리 탄성 바운스 이스터에그
logoWrap.onclick = () => {
  logoWrap.classList.remove('boing')
  void logoWrap.offsetWidth
  logoWrap.classList.add('boing')
}
logoWrap.addEventListener('animationend', (e) => {
  if (e.animationName === 'logo-boing') logoWrap.classList.remove('boing')
})

// 배경 석양 불티 파티클 (12개)
const emberHost = roots.title.querySelector<HTMLElement>('.title-embers')!
emberHost.replaceChildren()
for (let i = 0; i < 12; i++) {
  const spark = document.createElement('i')
  spark.style.setProperty('--x', `${18 + ((i * 23) % 74)}%`)
  spark.style.setProperty('--y', `${20 + ((i * 19) % 68)}%`)
  spark.style.setProperty('--dur', `${4.2 + (i % 4) * 1.1}s`)
  spark.style.setProperty('--delay', `${-(i * 0.65)}s`)
  spark.style.setProperty('--size', `${i % 3 === 0 ? 2 : 1.3}`)
  emberHost.append(spark)
}

saveGameOptions(getGameOptions())

let keyHandler: ((event: KeyboardEvent) => void) | undefined

window.addEventListener('keydown', (event) => {
  if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return
  keyHandler?.(event)
})

export function setKeyHandler(handler: ((event: KeyboardEvent) => void) | undefined) {
  keyHandler = handler
}

interface TitleHandlers {
  /** 난이도를 고른 뒤 1스테이지부터 시작한다 */
  onStart: (difficulty: DifficultyId) => void
  menuButtons?: { primary: string; primaryHover: string; secondary: string }
}

export function showScreen(id: 'title', handlers: TitleHandlers): void
export function showScreen(id: 'battle'): void
export function showScreen(id: ScreenId, handlers?: TitleHandlers) {
  for (const [key, root] of Object.entries(roots)) root.hidden = key !== id && !(id === 'result' && key === 'battle')
  if (id === 'title' && handlers) {
    if (handlers.menuButtons) {
      roots.title.style.setProperty('--btn-primary', `url("${handlers.menuButtons.primary}")`)
      roots.title.style.setProperty('--btn-primary-hover', `url("${handlers.menuButtons.primaryHover}")`)
      roots.title.style.setProperty('--btn-secondary', `url("${handlers.menuButtons.secondary}")`)
    }
    // 타이틀 진입 시마다 다단계 플래시 인트로 연출 재생 (로고·배경·메뉴 순차 등장)
    roots.title.classList.remove('intro-ready', 'intro-skipped')
    void roots.title.offsetWidth
    roots.title.classList.add('intro-ready')
    bindTitleMenu(handlers.onStart)
  }
}

function bindTitleMenu(startWith: (difficulty: DifficultyId) => void) {
  const buttons = Array.from(roots.title.querySelectorAll<HTMLButtonElement>('.menu button[data-act]'))
  const modal = roots.title.querySelector<HTMLElement>('#title-modal')!
  const modalTitle = modal.querySelector<HTMLElement>('.modal-title')!
  const modalBody = modal.querySelector<HTMLElement>('.modal-body')!
  const modalActions = modal.querySelector<HTMLElement>('.modal-actions')!

  let activeIndex = 0
  let introDone = getGameOptions().reducedMotion
  const introTimer = window.setTimeout(() => { introDone = true }, 2400)

  const skipIntro = () => {
    if (introDone) return
    introDone = true
    window.clearTimeout(introTimer)
    roots.title.classList.add('intro-skipped')
  }

  roots.title.onpointerdown = (e) => {
    if (!introDone && !(e.target as HTMLElement)?.closest('.menu button')) {
      skipIntro()
    }
  }

  const setActive = (index: number, focus = false) => {
    activeIndex = (index + buttons.length) % buttons.length
    buttons.forEach((btn, i) => btn.classList.toggle('active', i === activeIndex))
    if (focus) buttons[activeIndex].focus({ preventScroll: true })
  }

  const focusSoon = (el: HTMLElement | null) => {
    if (!el) return
    requestAnimationFrame(() => el.focus({ preventScroll: true }))
  }

  const closeModal = () => {
    modal.hidden = true
    setActive(activeIndex, false)
    focusSoon(buttons[activeIndex])
  }

  const makeModalBtn = (label: string, onClick: () => void, primary = false) => {
    const btn = document.createElement('button')
    btn.type = 'button'
    btn.textContent = label
    if (primary) btn.className = 'primary'
    btn.onclick = onClick
    return btn
  }

  // 새 전투: 난이도를 고르면 1스테이지부터 시작한다. 마지막 선택(기본 중간)에 포커스를 둔다
  const onStart = () => {
    const opts = getGameOptions()
    modalTitle.textContent = '난이도 선택'
    modalBody.replaceChildren()
    const note = document.createElement('p')
    note.className = 'modal-note'
    note.textContent = '3개 스테이지를 차례로 돌파한다. 난이도는 인간 진영의 체력·공격력·병력 출현 빈도·기지 체력에 적용된다.'
    modalBody.append(note)
    const choose = (id: DifficultyId) => {
      saveGameOptions({ ...getGameOptions(), difficulty: id })
      modal.hidden = true
      startWith(id)
    }
    const choices = difficultyOrder.map((id) => makeModalBtn(difficulties[id].name, () => choose(id), id === opts.difficulty))
    modalActions.replaceChildren(...choices, makeModalBtn('취소 (Esc)', closeModal))
    modal.hidden = false
    focusSoon(choices[difficultyOrder.indexOf(opts.difficulty)])
  }

  const openLoadModal = () => {
    const records = getBattleRecords()
    modalTitle.textContent = '전투 기록 (Load)'
    modalBody.replaceChildren()
    if (records.length === 0) {
      const p = document.createElement('p')
      p.className = 'modal-note'
      p.textContent = '저장된 전투 기록이 없습니다. 새 전투를 시작해 기록을 남겨보세요.'
      modalBody.append(p)
    } else {
      const list = document.createElement('ul')
      list.className = 'record-list'
      for (const rec of records) {
        const li = document.createElement('li')
        li.innerHTML = `<b class="${rec.victory ? 'win' : 'lose'}">${rec.victory ? '승리' : '패배'}</b><span>${rec.stageText ? `${rec.stageText} · ` : ''}${rec.timeText} · 처치 ${rec.killed} · 용병 ${rec.mercsHired}</span><small>${rec.date}</small>`
        list.append(li)
      }
      modalBody.append(list)
    }
    modalActions.replaceChildren(
      makeModalBtn('새 전투 시작', () => { modal.hidden = true; onStart() }, true),
      makeModalBtn('닫기 (Esc)', closeModal),
    )
    modal.hidden = false
    focusSoon(modalActions.querySelector<HTMLButtonElement>('button'))
  }

  const openOptionsModal = () => {
    const renderOptions = () => {
      const opts = getGameOptions()
      modalTitle.textContent = '환경 설정 (Options)'
      modalBody.replaceChildren()

      const speedRow = document.createElement('div')
      speedRow.className = 'opt-row'
      speedRow.innerHTML = '<span>기본 전투 배속</span>'
      const speedBtn = makeModalBtn(`×${opts.defaultSpeed}`, () => {
        saveGameOptions({ ...opts, defaultSpeed: opts.defaultSpeed === 1 ? 2 : 1 })
        renderOptions()
      }, opts.defaultSpeed === 2)
      speedRow.append(speedBtn)

      const motionRow = document.createElement('div')
      motionRow.className = 'opt-row'
      motionRow.innerHTML = '<span>화면 연출 (모션)</span>'
      const motionBtn = makeModalBtn(opts.reducedMotion ? '최소화' : '켜짐', () => {
        saveGameOptions({ ...opts, reducedMotion: !opts.reducedMotion })
        renderOptions()
      }, !opts.reducedMotion)
      motionRow.append(motionBtn)

      const keys = document.createElement('p')
      keys.className = 'modal-note keys'
      keys.textContent = '메뉴: ↑↓ / Enter · 전투: 1~4 라인 · Q/W/E 용병 · F 배속 · Space 일시정지'

      modalBody.append(speedRow, motionRow, keys)
      modalActions.replaceChildren(makeModalBtn('확인 (Esc)', closeModal, true))
    }

    renderOptions()
    modal.hidden = false
    focusSoon(modalActions.querySelector<HTMLButtonElement>('button'))
  }

  const openExitModal = () => {
    modalTitle.textContent = '게임 종료 (Exit)'
    modalBody.replaceChildren()
    const msg = document.createElement('p')
    msg.className = 'modal-note'
    msg.textContent = 'WE ARE LEGION을 종료하시겠습니까?'
    modalBody.append(msg)

    const confirmExit = makeModalBtn('종료', () => {
      window.close()
      msg.textContent = '브라우저 탭은 보안 정책상 자동으로 닫히지 않습니다. 브라우저 탭을 직접 닫아주세요.'
    }, true)
    modalActions.replaceChildren(confirmExit, makeModalBtn('취소 (Esc)', closeModal))
    modal.hidden = false
    focusSoon(modalActions.querySelector<HTMLButtonElement>('button:last-child'))
  }

  const triggerAct = (act: MenuAct) => {
    if (act === 'start') {
      modal.hidden = true
      onStart()
    } else if (act === 'load') {
      openLoadModal()
    } else if (act === 'options') {
      openOptionsModal()
    } else if (act === 'exit') {
      openExitModal()
    }
  }

  buttons.forEach((btn, idx) => {
    btn.onmouseenter = () => { if (modal.hidden) setActive(idx) }
    btn.onfocus = () => { if (modal.hidden) setActive(idx) }
    btn.onclick = () => {
      setActive(idx)
      triggerAct(btn.dataset.act as MenuAct)
    }
  })

  modal.onclick = (event) => {
    if (event.target === modal) closeModal()
  }

  modal.hidden = true
  setActive(0, true)

  setKeyHandler((event) => {
    if (!modal.hidden) {
      if (event.key === 'Escape') {
        event.preventDefault()
        closeModal()
      }
      return
    }
    const key = event.key
    if (key === 'ArrowDown' || key === 's' || key === 'S') {
      event.preventDefault()
      setActive(activeIndex + 1, true)
    } else if (key === 'ArrowUp' || key === 'w' || key === 'W') {
      event.preventDefault()
      setActive(activeIndex - 1, true)
    } else if (key === 'Enter' || key === ' ') {
      event.preventDefault()
      event.stopPropagation()
      triggerAct(buttons[activeIndex].dataset.act as MenuAct)
    }
  })
}

export interface ResultInfo {
  victory: boolean
  timeText: string
  mercsHired: number
  killed: number
  /** 예: "1/3 국경 초소 · 중간" */
  stageText: string
  /** 이겼고 다음 스테이지가 있으면 그 이름 */
  nextStageName?: string
  /** 마지막 스테이지까지 깼다 */
  allCleared: boolean
  onRetry: () => void
  /** 다음 스테이지로 (있을 때만) */
  onNext?: () => void
  onTitle: () => void
}

export function showResult(info: ResultInfo) {
  const now = new Date()
  const stamp = `${String(now.getMonth() + 1).padStart(2, '0')}/${String(now.getDate()).padStart(2, '0')} ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`
  pushBattleRecord({
    date: stamp,
    victory: info.victory,
    timeText: info.timeText,
    mercsHired: info.mercsHired,
    killed: info.killed,
    stageText: info.stageText,
  })

  roots.result.hidden = false
  roots.result.dataset.outcome = info.victory ? 'victory' : 'defeat'
  roots.result.querySelector('h2')!.textContent = info.allCleared ? '전체 클리어!' : info.victory ? '승리!' : '패배…'
  roots.result.querySelector('.summary')!.textContent = info.allCleared
    ? '왕도의 성벽마저 무너졌다. 군단이 인간의 땅을 손에 넣었다.'
    : info.victory
      ? `인간의 거점이 무너졌다. 다음 목표는 ${info.nextStageName}.`
      : '군단의 둥지가 함락되었다. 전략을 바꿔 다시 도전하자.'
  roots.result.querySelector('.stage-line')!.textContent = info.stageText
  roots.result.querySelector('[data-stat="time"]')!.textContent = info.timeText
  roots.result.querySelector('[data-stat="mercs"]')!.textContent = `${info.mercsHired}명`
  roots.result.querySelector('[data-stat="killed"]')!.textContent = `${info.killed}명`
  const next = roots.result.querySelector<HTMLButtonElement>('[data-act="next"]')!
  const retry = roots.result.querySelector<HTMLButtonElement>('[data-act="retry"]')!
  const title = roots.result.querySelector<HTMLButtonElement>('[data-act="title"]')!
  next.hidden = !info.onNext
  next.onclick = info.onNext ?? null
  // 다음 스테이지가 있으면 그쪽이 주 버튼, 다시 하기는 보조 버튼
  retry.classList.toggle('primary', !info.onNext)
  retry.onclick = info.onRetry
  title.onclick = info.onTitle
  ;(info.onNext ? next : retry).focus({ preventScroll: true })
  setKeyHandler((event) => {
    if (event.key === 'Enter') {
      event.preventDefault()
      ;(info.onNext ?? info.onRetry)()
    }
    if (event.key === 'r' || event.key === 'R') { event.preventDefault(); info.onRetry() }
    if (event.key === 'Escape') info.onTitle()
  })
}

export function hideResult() {
  roots.result.hidden = true
}

export function formatTime(ms: number) {
  const seconds = Math.floor(ms / 1000)
  return `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`
}
