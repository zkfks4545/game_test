// 전투 효과음. Phaser 사운드(main.ts의 noAudio)는 끈 채 Web Audio를 직접 쓴다.
// 그림 에셋처럼 Vite import로 파일 주소를 받고, 첫 클릭·키 입력 때 오디오를 켜고 불러온다.
import slimeAttackA from '../assets/sfx/slime-attack-a.wav'
import slimeAttackB from '../assets/sfx/slime-attack-b.wav'
import slimeAttackC from '../assets/sfx/slime-attack-c.wav'

interface SfxBank {
  /** 재생할 때마다 이 중 하나를 무작위로 고른다 */
  urls: string[]
  volume: number
  /** 재생 속도(음 높이)를 1 ± pitchJitter 범위에서 흔든다 */
  pitchJitter: number
  /** 같은 소리를 이 간격(실제 ms)보다 촘촘하게 다시 내지 않는다 */
  minGapMs: number
  /** 같은 소리가 동시에 울리는 최대 개수 */
  maxVoices: number
}

const banks = {
  // 원본: gelatin_hit(GEN_1).wav의 0.07·2.98·6.46초 타격. 220ms, 최대 -8dB (_preview/slime-attack-sfx/build.mjs)
  slimeAttack: { urls: [slimeAttackA, slimeAttackB, slimeAttackC], volume: 1, pitchJitter: 0.05, minGapMs: 40, maxVoices: 4 },
} satisfies Record<string, SfxBank>

export type SfxId = keyof typeof banks

let ctx: AudioContext | undefined
let master: GainNode | undefined
const buffers = new Map<string, AudioBuffer>()
const voices = new Map<SfxId, number>()
const lastPlayed = new Map<SfxId, number>()

/** 브라우저는 사용자 입력 전에는 소리를 막으므로, 첫 입력 때 오디오를 켠다 */
export function initSfx() {
  const unlock = () => {
    if (!ctx) {
      ctx = new AudioContext()
      master = ctx.createGain()
      master.connect(ctx.destination)
      void loadAll(ctx)
    }
    void ctx.resume().then(() => {
      if (ctx?.state !== 'running') return
      document.removeEventListener('pointerdown', unlock, true)
      document.removeEventListener('keydown', unlock, true)
    })
  }
  document.addEventListener('pointerdown', unlock, true)
  document.addEventListener('keydown', unlock, true)
}

async function loadAll(audio: AudioContext) {
  const urls = new Set(Object.values(banks).flatMap((bank) => bank.urls))
  await Promise.all([...urls].map(async (url) => {
    try {
      const response = await fetch(url)
      buffers.set(url, await audio.decodeAudioData(await response.arrayBuffer()))
    } catch { /* 소리를 못 불러와도 게임은 그대로 진행한다 */ }
  }))
}

export function playSfx(id: SfxId) {
  if (!ctx || !master || ctx.state !== 'running') return
  const bank: SfxBank = banks[id]
  const now = performance.now()
  if (now - (lastPlayed.get(id) ?? -Infinity) < bank.minGapMs) return
  if ((voices.get(id) ?? 0) >= bank.maxVoices) return
  const buffer = buffers.get(bank.urls[Math.floor(Math.random() * bank.urls.length)])
  if (!buffer) return

  const source = ctx.createBufferSource()
  source.buffer = buffer
  source.playbackRate.value = 1 + (Math.random() * 2 - 1) * bank.pitchJitter
  const gain = ctx.createGain()
  gain.gain.value = bank.volume
  source.connect(gain).connect(master)
  source.onended = () => {
    voices.set(id, (voices.get(id) ?? 1) - 1)
    gain.disconnect()
  }
  lastPlayed.set(id, now)
  voices.set(id, (voices.get(id) ?? 0) + 1)
  source.start()
}
