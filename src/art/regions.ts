import { Pix } from './pixel.ts'
import { world, type Region } from '../game/data.ts'

// Zenith, horizon, sun, distant peaks, foothills, foliage, deep shade, lane.
const palettes: Record<Region, string[]> = {
  citadel: ['241639','b34761','ff8680','7b3759','53294e','372043','211630','614053'],
  border:  ['40374e','d4ad89','ffdfab','948077','655c61','414744','292632','71574c'],
  outpost: ['384367','f8b477','ffe5a4','a17a77','616473','374c4c','222835','74523f'],
  village: ['59518a','ffce86','fff4bc','c1867c','927070','59613e','30313b','886349'],
  road:    ['492554','ff9356','ffe494','c76055','954a52','5e3941','331f34','7c4b45'],
  palace:  ['6a214d','ff994e','ffedaa','d65d4e','a6414d','693247','37203b','8b5954'],
}

function mix(a: string, b: string, t: number) {
  return '#' + [1,3,5].map(i => {
    const v = parseInt(a.slice(i,i+2),16)
    return Math.round(v + (parseInt(b.slice(i,i+2),16)-v)*t).toString(16).padStart(2,'0')
  }).join('')
}

export function paintRegion(region: Region) {
  const { width: w, height: h, groundY } = world
  const p = new Pix(w,h)
  const [sky,light,sun,far,hill,leaf,ink,soil] = palettes[region].map(c => '#' + c)
  let seed = 2026 + Object.keys(palettes).indexOf(region)
  const rand = (n: number) => Math.floor(((seed = (Math.imul(seed,1664525)+1013904223) >>> 0)/4294967296)*n)
  const night = region === 'citadel'
  const royal = region === 'palace'
  const [sx,sy,r] = {citadel:[374,102,37],border:[239,124,21],outpost:[412,112,25],
    village:[274,119,28],road:[215,121,36],palace:[325,112,70]}[region]

  // Banded light with a dithered penumbra.
  const ramp = Array.from({length:32},(_,i)=>mix(sky,light,i/31))
  const glow = ramp.map(c=>Array.from({length:13},(_,i)=>mix(c,sun,i/16)))
  for(let y=0;y<205;y++) for(let x=0;x<w;x++){
    const d = Math.hypot(x-sx,y-sy)
    const s = Math.min(31,Math.floor(y/5.7 + ((x%2)*2+(y%2))/4))
    p.set(x,y,glow[s][Math.max(0,Math.round(12*Math.exp(-d*d/(r*r*4))))])
  }
  if(night) for(let i=0;i<145;i++) p.set(rand(w),rand(130),i%5?hill:light)
  p.ellipse(sx,sy,r,r,sun)
  if(night) for(let i=0;i<52;i++){
    const x=rand(54)-27, y=rand(54)-27
    if(Math.hypot(x,y)<29) p.ellipse(sx+x,sy+y,rand(6),rand(4), '#f27a7c')
  }
  for(let i=0;i<25;i++){
    const x=rand(w), y=30+rand(118), size=4+rand(14)
    const c = mix(ramp[Math.floor(y/6)],sky,region==='border' ? .58 : .32)
    const parts = Array.from({length:15},()=>[x+rand(size*7),rand(size)+2])
    if(Math.abs(x+size*3-sx)<r+size*4 && Math.abs(y-sy)<r*.8) continue
    for(const dy of [2,0]){
      for(const [a,b] of parts) p.ellipse(a,y-b/2+dy,b*1.5,b*.62,dy?mix(c,light,.4):c)
    }
    p.rect(x-25,y+3,rand(85)+16,1,mix(c,light,.6))
  }
  for(let i=0;i<10;i++){
    const x=330+rand(90), y=81+rand(30)
    p.line(x-3,y-1,x,y+1,sky).line(x,y+1,x+2,y-1,sky)
  }
  for(let layer=0;layer<2;layer++){
    const c=layer?hill:far
    let jitter=0
    for(let x=0;x<w;x++){
      jitter=.89*jitter+rand(5)-2
      const y=157+layer*28+17*Math.sin(x*.025+layer*2)+6*Math.sin(x*.087)+jitter-Math.abs(x-320)*.09
      p.rect(x,y,1,230-y,c)
      if(rand(4)===0) p.line(x,y,x+rand(9),y+rand(14),mix(c,light,.12))
    }
  }
  function flag(x:number,y:number,n:number){
    p.line(x,y,x,y+n,ink).set(x,y-1,sun)
    if(n>40){
      const a=Math.min(n*.6,43)
      p.poly([[x,y],[x-a*.5,y+4],[x-a,y+1],[x-a*.75,y+10],[x-a,y+19],[x-a*.42,y+22],[x,y+17]],'#8d3941')
      p.line(x-1,y+2,x-a*.5,y+6,'#ce7452').rect(x-13,y+6,2,11,'#da9961').rect(x-17,y+9,10,2,'#da9961')
      return
    }
    p.poly([[x,y],[x-n*.6,y+2],[x-n,y],[x-n*.8,y+4],[x-n*1.1,y+7],[x,y+6]],night?'#b23b56':'#a23843')
    p.line(x-1,y+1,x-n*.55,y+3,'#db7853')
  }
  function tower(x:number,y:number,b:number,stone:string,roof:string){
    const shade=mix(stone,ink,.42)
    p.rect(x-b,y,b*2,211-y,stone).rect(x-b,y,b*.75,211-y,shade)
    for(let j=y+4;j<202;j+=14){
      p.rect(x-b-1,j-4,b*2+2,2,shade)
      for(let i=-b+3;i<b;i+=6) p.rect(x+i,j,2,6,shade).rect(x+i,j+1,1,4,night?'#ef6072':light)
    }
    p.poly([[x-b-3,y],[x,y-b*2.9],[x+b+3,y]],roof)
    p.poly([[x,y-b*2.9],[x+b+3,y],[x+2,y]],mix(roof,light,.27))
    p.rect(x-b-2,y-2,b*2+4,2,mix(stone,sun,.45))
    flag(x,y-b*2.9-10,b+10)
  }
  function pine(x:number,y:number,n:number,c:string){
    for(let j=0;j<4;j++){
      const t=y-n+j*n*.18, a=n*(.075+j*.033)
      p.poly([[x,t],[x-a,t+n*.46],[x,t+n*.39],[x+a,t+n*.46]],c)
    }
  }
  for(let i=0;i<190;i++) pine(rand(w),213,14+rand(39),mix(hill,leaf,.55))

  if(night){
    for(const [x,y,b] of [[98,144,9],[134,114,12],[190,124,10],[228,151,8],[158,100,15],[178,148,9]])
      tower(x,y,b,'#482144','#321a3c')
    p.ellipse(158,133,10,10,ink).ellipse(158,133,8,8,'#d64364')
    for(let i=0;i<8;i++) p.line(158,133,158+9*Math.cos(i*.785),133+9*Math.sin(i*.785),hill)
    for(let x=0;x<255;x++) p.rect(x,158+Math.abs(x-145)*.43+rand(6),1,74,leaf)
    for(let x=218;x<510;x+=39){
      p.rect(x,177,40,7,leaf).rect(x,175,40,2,hill).rect(x,182,7,37,leaf)
      for(let j=0;j<16;j++) p.rect(x+7+j,183,32-2*j,Math.round(15-Math.sqrt(256-(16-j)**2)),leaf)
    }
    for(let i=0;i<35;i++) pine(454+rand(170),218,48+rand(67),leaf)
  }

  function lookout(x:number,y:number,b:number){
    for(const dx of [-b,b]) p.rect(x+dx-2,y,5,220-y,ink).rect(x+dx+2,y,1,220-y,soil)
    for(let a=y+14;a<209;a+=24){
      p.line(x-b,a,x+b,a+24,leaf).line(x+b,a,x-b,a+24,leaf)
    }
    p.rect(x-b-5,y+10,2*b+11,7,ink).rect(x-b-5,y+10,2*b+11,2,soil)
    p.poly([[x-b-8,y],[x,y-b],[x+b+8,y]],ink)
    p.line(x,y-b,x+b+8,y,soil)
    flag(x,y-b-18,19)
    p.ellipse(x,y+6,3,4,'#f78039').rect(x,y+4,2,5,sun)
  }
  if(region==='border'||region==='outpost'){
    const camp=region==='outpost'
    if(camp){
      for(let i=0;i<12;i++){
        const x=rand(440)+92,y=158+rand(34)
        p.poly([[x-40,210],[x,y],[x+42,210]],'#916554').poly([[x,y],[x+42,210],[x+12,210]],soil)
      }
      for(let x=0;x<w;x+=6){
        const y=170+rand(6)+Math.sin(x*.022)*9
        p.rect(x,y,6,220-y,'#513639').rect(x,y,3,220-y,soil).line(x,y,x+2,y-5,soil)
      }
      p.rect(0,192,w,5,ink).rect(0,192,w,1,'#92664c')
      for(const x of [148,256,381,493]) lookout(x,118+rand(28),15)
      for(let x=110;x<555;x+=63) p.rect(x,180,3,29,ink).ellipse(x,177,4,7,'#d65d36').ellipse(x,179,2,4,sun)
    }else{
      lookout(487,155,9)
      for(const x of [138,313,428]){
        for(let i=0;i<30;i++) p.ellipse(x-i*2+rand(15),184-i*2+rand(9),4+rand(9)+i*.28,5+rand(6)+i*.2,mix(hill,sky,.28))
        for(let i=0;i<12;i++) p.ellipse(x-15+rand(28),190,4,5+rand(15),i%2?'#b3583c':'#ed9854')
      }
      for(const x of [178,206,402,527]) flag(x,102+rand(43),92)
      for(let x=0;x<w;x+=22+rand(30)) p.line(x,216,x+27,184,ink).line(x+22,216,x,190,ink)
    }
  }

  if(region==='village'){
    tower(485,144,10,'#bb8664','#6c4250')
    for(let i=0;i<21;i++){
      const x=rand(w),y=155+rand(42),b=12+rand(14)
      p.rect(x-b,y,2*b,212-y,'#ba835d').rect(x-b,y,b,212-y,'#835555')
      p.rect(x+5,y-b,5,b,soil)
      p.poly([[x-b-5,y],[x-6,y-b*.83],[x+10,y-b*.83],[x+b+5,y]],'#834449')
      p.line(x-6,y-b*.83,x+10,y-b*.83,'#e28855')
      p.rect(x-b,y,b*2,3,'#694143')
      for(let a=x-b+5;a<x+b-3;a+=9) p.rect(a,y+7,5,8,soil).rect(a+1,y+8,3,5,sun)
    }
    const x=172,y=131
    p.poly([[x-20,207],[x-10,y],[x+10,y],[x+21,207]],'#d6a36e')
    p.poly([[x-16,y],[x,y-19],[x+16,y]],'#874550')
    for(let i=0;i<4;i++){
      const a=i*Math.PI/2+.57, c=Math.cos(a),s=Math.sin(a)
      p.line(x,y,x+c*45,y+s*45,ink)
      p.poly([[x+c*12,y+s*12],[x+c*44,y+s*44],[x+c*44-s*8,y+s*44+c*8],[x+c*12-s*5,y+s*12+c*5]],'#86534b')
      for(let j=15;j<44;j+=4) p.line(x+c*j,y+s*j,x+c*j-s*6,y+s*j+c*6,'#d39b63')
    }
    p.ellipse(x,y,4,4,soil)
  }
  if(royal||region==='road'){
    const x=royal?322:447, b=royal?15:8, y=royal?97:134
    const stone=royal?'#ffe1ac':'#df9878'
    for(const i of [-6,-4,4,6,-2,2,0]) tower(x+i*b,y+Math.abs(i)*9,b,stone,'#70405b')
    const top=royal?158:180
    p.rect(0,top,w,212-top,royal?'#d88a70':'#af665e').rect(0,top,w,5,stone)
    for(let a=0;a<w;a+=10) p.rect(a,top-4,6,5,stone)
    for(let a=0;a<w;a+=36) p.rect(a,top,6,212-top,'#dc8d68').rect(a+9,top+9,4,11,hill)
    for(const i of [-1,1]) tower(x+i*b*2,top-12,b,stone,'#6e334b')
    p.ellipse(x,top+21,b+1,b+5,stone).ellipse(x,top+21,b-2,b+2,leaf).rect(x-b+2,top+21,b*2-3,30,leaf)
    if(royal){
      p.ellipse(x,125,12,12,soil).ellipse(x,125,10,10,'#a13d45')
      for(let j=0;j<12;j++) p.line(x,125,x+10*Math.cos(j*.524),125+10*Math.sin(j*.524),sun)
      for(const a of [117,173,470,526]){
        tower(a,128,17,'#d99170','#6c344d')
        p.rect(a-7,134,14,46,'#a43243').rect(a-1,142,2,18,'#eca552').rect(a-5,147,10,2,'#eca552')
      }
    }
  }
  // Keep the action band subdued and reserve the bottom strip for the HUD.
  p.rect(0,208,w,h-208,leaf)
  for(let i=0;i<250;i++){
    const x=rand(w), y=215+rand(10)
    p.ellipse(x,y,4+rand(20),5+rand(12),i%3?leaf:mix(leaf,ink,.35))
  }
  if(region==='road'){
    p.poly([[438,201],[458,201],[317,244],[150,244]],soil)
    for(let i=0;i<8;i++){
      const x=420-i*38, y=204+i*5
      p.rect(x,y-9-i,3,11+i,ink).line(x,y-6-i,x-38,y-2-i,ink)
      if(i%2) flag(x,y-33-i*6,35+i*6)
    }
    for(let i=0;i<23;i++) pine(481+rand(130),229,45+rand(60),leaf)
  }
  const edge=groundY-20
  for(let x=0;x<w;x+=3){
    const y=edge-6-rand(9)
    p.rect(x,y,4,edge-y,ink).line(x,y,x-2,y-rand(5),ink)
  }
  p.rect(0,edge,w,h-edge,ink).rect(0,edge,w,26,soil)
  const shine=mix(soil,light,.25), shade=mix(soil,ink,.35)
  for(let y=edge;y<edge+26;y+=6){
    for(let x=-rand(29);x<w;x+=18+rand(16)){
      p.rect(x,y,12+rand(6),1,shine).rect(x+3,y+5,14,1,shade)
      if(royal||region==='road') p.rect(x,y,1,6,shade)
    }
  }
  for(let i=0;i<540;i++){
    const x=rand(w), y=edge+27+rand(62)
    p.rect(x,y,2+rand(14),1+rand(3),mix(ink,soil,.22))
    if(i%4===0) p.line(x,edge+9+20,x+rand(8)-4,edge+25-rand(5),ink)
  }
  return p
}
