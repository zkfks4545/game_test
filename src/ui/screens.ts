// HTML 오버레이 화면 전환 (타이틀 / 전투 / 결과) 및 셀 레이어 플래시 타이틀 인트로·조작
import type { Region } from '../game/data.ts'
import titleCelBgUrl from '../assets/title-cel-bg.png'
import titleCelHumansUrl from '../assets/title-cel-human-formation.png'
import titleCelMonstersUrl from '../assets/title-cel-monsters-restored.png'
import titleFrameUrl from '../assets/title-layer-frame.png'
import titleLogoUrl from '../assets/title-logo.png'
import stageVictoryArtUrl from '../assets/stage-victory.png'
import defeatArtUrl from '../assets/result-defeat.png'
import finalVictoryArtUrl from '../assets/result-final.png'

type ScreenId = 'title' | 'battle' | 'result'
type MenuAct = 'start' | 'load' | 'options' | 'exit'

export interface GameOptions {
  defaultSpeed: 1 | 2
  reducedMotion: boolean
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
      }
    }
  } catch { /* ignore storage errors */ }
  return { defaultSpeed: 1, reducedMotion: false }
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
  /** 1스테이지(쉬움)부터 시작한다 */
  onStart: () => void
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

function bindTitleMenu(onStart: () => void) {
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

// 일반 승리 대사: 앞 문장은 승전 대사와 잡담 중 무작위, 뒤 문장은 늘 "다음 목표는 ○○다!"
// 어느 지역에서나 나오는 잡담
const victoryBanter = [
  '국경 넘기 전에 인원 좀 세자.\n슬라임, 자꾸 둘로 갈라지지 마!',
  '여기도 접수! 다들 잔 들어!\n…드라큘라, 그거 와인 맞지?',
  '슬라임, 그 왕관 어디서 났니?\n…왜 네 게 더 반짝여?',
  '왕한테 전갈을 보내라!\n도망갈 땐 왕좌 두고 가라고!',
  '고블린, 전리품은 나중에 나눈다.\n주머니에 넣은 거 다 보인다?',
  '미믹, 보물상자 흉내는 그만 내.\n아까 우리 편도 깨물었잖아!',
  '임프들아, 불꽃놀이는 적한테만!\n내 망토 끝이 또 그을렸어!',
  '웨어캣, 승리 기념 낮잠은 좋은데\n왜 하필 내 왕좌 위야?',
  '서큐버스, 포로들한테 윙크 금지!\n다들 집에 안 간다잖아!',
  '마녀야, 그 수상한 냄비는 뭐니?\n…아, 오늘 저녁 메뉴라고?',
  '가고일, 이제 움직여도 돼.\n전투 끝났어. 석상 놀이 끝!',
]

// 그 지역을 이겼을 때만 후보에 더해지는 잡담 (반격을 막 시작한 마왕성 인근 등)
const victoryBanterByRegion: Partial<Record<Region, string[]>> = {
  citadel: ['감히 내 집 앞까지 쳐들어왔겠다?\n좋아, 이번엔 우리가 놀러 가자!'],
}

// 지역별 승전 대사 (그 지역을 이겼을 때만 후보에 들어간다)
const victoryOrders: Partial<Record<Region, string>> = {
  citadel: '내 성을 노린 대가는 톡톡히 치렀겠지?',
  border: '국경을 넘었다!\n내 깃발을 더 높이 들어라!',
  outpost: '저 망루에 내 깃발이 제법 어울리는군.',
  village: '성문까지 날 호위할 영광을 주마!',
  road: '보이느냐?\n저게 곧 내 성이 될 왕궁이다!',
}

// 어느 지역에서나 나오는 승전 대사: 군단을 북돋는 가벼운 자신감.
// 잡담과 구분하려고 부하의 엉뚱한 행동이나 "…" 뒤 반전 개그는 넣지 않는다.
const victorySolemn = [
  '어떠냐, 인간들아!\n이게 바로 마왕군의 실력이다!',
  '자, 깃발 꽂자!\n오늘부터 여긴 우리 땅이다!',
  '두려워하라, 인간들아!\n마왕군의 진격은 이제 시작이다!',
  '역시 나의 군단이다!\n이 기세라면 왕궁도 금방이겠군!',
  '다친 녀석은 없겠지?\n좋아, 다 같이 다음 전장으로 간다!',
  '좋아, 이번에도 우리 승리다!\n이 기세 그대로 밀고 간다!',
  '다들 수고했다!\n숨 한 번 돌리고, 다시 진군이다!',
]

function victoryMessage(region: Region, next: string) {
  // 승전 대사와 잡담을 반반 확률로 고른 뒤 그 안에서 하나를 뽑는다.
  const roll = Math.random() * 2
  const solemn = [victoryOrders[region] ?? '나의 군단이여, 이 기세로 진군하라!', ...victorySolemn]
  const banter = [...(victoryBanterByRegion[region] ?? []), ...victoryBanter]
  const pool = roll < 1 ? solemn : banter
  const line = pool[Math.min(pool.length - 1, Math.floor((roll % 1) * pool.length))]
  const hasBatchim = (next.charCodeAt(next.length - 1) - 0xac00) % 28 !== 0
  return { summary: `“${line}”`, target: `다음 목표는 ${next}${hasBatchim ? '이다' : '다'}!` }
}

const resultArt = {
  'stage-victory': { src: stageVictoryArtUrl, alt: '불타는 요새 앞에서 승리를 축하하는 마왕군' },
  defeat: { src: defeatArtUrl, alt: '쓰러진 마왕군과 깃발을 들고 환호하는 인간 기사단' },
  final: { src: finalVictoryArtUrl, alt: '왕궁 왕좌에 앉아 승리를 축하하는 마왕과 군단' },
}

export interface ResultInfo {
  region: Region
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
  // 스테이지 승리·패배·최종 승리가 같은 배치(왼쪽 원화 + 오른쪽 기록)를 쓰고 원화와 색만 바꾼다.
  const screen = info.allCleared ? 'final' : info.victory ? 'stage-victory' : 'defeat'
  const art = resultArt[screen]
  const artImage = roots.result.querySelector<HTMLImageElement>('.result-art')!
  artImage.src = art.src
  artImage.alt = art.alt
  roots.result.dataset.screen = screen
  roots.result.classList.add('illustrated')
  roots.result.querySelector('h2')!.textContent = info.allCleared ? '전체 클리어!' : info.victory ? '승리!' : '패배…'
  const message = info.victory && !info.allCleared && info.nextStageName
    ? victoryMessage(info.region, info.nextStageName)
    : undefined
  roots.result.querySelector('.summary')!.textContent = message?.summary ?? (info.allCleared
    ? '왕도의 성벽마저 무너졌다.\n군단이 인간의 땅을 손에 넣었다.'
    : '군단의 둥지가 함락되었다.\n전략을 바꿔 다시 도전하자.')
  roots.result.querySelector('.next-target')!.textContent = message?.target ?? ''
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
