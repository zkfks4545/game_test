import assert from 'node:assert/strict'
import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { encodeGif, writePng } from '../../scripts/pixel-io.mjs'

process.chdir(fileURLToPath(new URL('.', import.meta.url)))

const sw=48, sh=54, width=66, height=62, ox=7, oy=5
const source=readFileSync('anchor.rgba')
const outline=[42,10,31,255]
const rear=[80,23,50,255]
const wood=[126,36,73,255]
const woodShade=[105,24,57,255]
const brass=[217,169,64,255]
const goldLight=[239,190,94,255]
const goldShade=[164,112,49,255]
const layers=Object.fromEntries(['back','lid','head','body','hands'].map(name=>[name,Buffer.alloc(source.length)]))
const faceRanges=[
  [22,31],[21,33],[21,34],[20,34],[13,35],[12,36],[12,36],[12,38],
  [11,39],[9,39],[9,39],[9,38],[10,38],[12,37],[12,36],[11,36],
  [10,37],[9,37],[9,37],[10,37],[10,36],[10,35],[12,35],[13,35],[16,35],[23,29],
]
for(let y=0;y<sh;y++) for(let x=0;x<sw;x++){
  const i=(y*sw+x)*4
  if(!source[i+3]) continue
  const bounds=faceRanges[y-10]
  const hand=(y>=33 && y<=36) && ((x>=16 && x<=22)||(x>=29 && x<=35))
  let part='back'
  if(hand) part='hands'
  else if(y>=35) part='body'
  else if(bounds && x>=bounds[0] && (x<=bounds[1] || (y>=18 && y<33))) part='head'
  else if(y<16 || (y<19 && x<5)) part='lid'
  source.copy(layers[part],i,i,i+4)
}

function pixel(image,w,x,y,color){
  if(x<0||y<0||x>=w||y>=image.length/(w*4)) return
  image.set(color,(y*w+x)*4)
}
function box(image,w,x,y,x2,y2,color){
  for(let py=y;py<=y2;py++) for(let px=x;px<=x2;px++) pixel(image,w,px,py,color)
}
function blit(from,fw,fh,into,iw,x,y){
  for(let py=0;py<fh;py++) for(let px=0;px<fw;px++){
    const i=(py*fw+px)*4
    if(from[i+3]) pixel(into,iw,x+px,y+py,from.subarray(i,i+4))
  }
}
function layerSheet(named,path,scale=1){
  const cols=named.length
  const dest=Buffer.alloc(width*cols*height*scale*scale*4)
  named.forEach((frame,idx)=>{
    for(let y=0;y<height;y++) for(let x=0;x<width;x++){
      const i=(y*width+x)*4
      for(let dy=0;dy<scale;dy++) for(let dx=0;dx<scale;dx++){
        const j=((y*scale+dy)*(width*cols*scale)+(idx*width+x)*scale+dx)*4
        frame.copy(dest,j,i,i+4)
      }
    }
  })
  writePng(path,width*cols*scale,height*scale,dest)
}

const neutral={lift:0, shift:0, tilt:0, tuck:0, close:0}
const pose=(changes={})=>({...neutral,...changes})
const keys={
  idle:[pose(),pose({tuck:1}),pose()],
  move:[pose({tilt:-3,shift:-1}),pose({lift:3,tilt:1,shift:1}),pose({lift:4,tilt:2,shift:1}),pose({tilt:-1})],
  attack:[pose(),pose({shift:-2,tilt:-3,tuck:2,close:-.06}),pose({shift:5,tilt:0,tuck:24,close:1}),pose({shift:1,tilt:0,tuck:12,close:.54}),pose()],
}
const timing={
  idle:{stops:[0,3,6],ms:115,loop:true},
  move:{stops:[0,3,4,6],ms:75,loop:true},
  attack:{stops:[0,2,5,8,12],ms:59,loop:false},
}
const closedMouthRow=35
const hingeY=35

function warpCanopy(from,out,close){
  const ky=1-.62*close
  for(let y=0;y<36;y++) for(let x=0;x<sw;x++){
    const sy=Math.round(hingeY+(y-hingeY)/ky)
    const sx=Math.round(x-7*close*(1-(y/36)))
    if(sx<0||sx>=sw||sy<0||sy>=sh) continue
    const i=(sy*sw+sx)*4
    if(from[i+3]) pixel(out,sw,x,y,from.subarray(i,i+4))
  }
}

function drawClosedLid(out,close){
  const open=Math.max(0,1-close)
  const y0=Math.round(20-7*open)
  const y1=Math.round(closedMouthRow-13*open)
  for(let y=y0;y<=y1;y++){
    const inset=Math.max(0,6-2*(y-y0))
    const left=4+inset, right=43-inset
    box(out,sw,left,y,right,y,outline)
    if(y===y0||y===y1) continue
    box(out,sw,left+1,y,right-1,y,y>=y1-3?woodShade:wood)
    box(out,sw,left+3,y,left+5,y,woodShade)
    if(y===y1-1) box(out,sw,left+1,y,right-1,y,brass)
    // Land the curved strap directly over the lock at x=27.
    const progress=(y-y0-1)/(y1-y0-2)
    const stripe=25-Math.round(4*(1-progress)**2)
    box(out,sw,stripe,y,stripe+4,y,brass)
    pixel(out,sw,stripe,y,goldShade)
    pixel(out,sw,stripe+4,y,goldShade)
    box(out,sw,stripe+1,y,stripe+2,y,goldLight)
  }
}
function restoreCoveredRim(local){
  box(local,sw,16,35,22,35,outline)
  box(local,sw,29,35,35,35,outline)
  box(local,sw,16,36,22,36,brass)
  box(local,sw,29,36,35,36,brass)
}
function fillInterior(local,close){
    // The inside of the chest extends behind the hair and face.
    for(let y=10;y<=35;y++){
      const top=Math.round(12+15*Math.max(0,close))
      if(y<top) continue
      const right=y<19?32:Math.min(31,36-Math.floor((y-20)/4))
      const left=y<16?16:8
      box(local,sw,left,y,right,y,rear)
      box(local,sw,left+2,y,right,y,outline)
    }
    warpCanopy(layers.back,local,close)
}
function skinComposite(p){
  const local=Buffer.alloc(source.length)
  if(p.tuck===0&&p.close===0){source.copy(local);return local}
  const close=p.close
  if(close<.8){
    fillInterior(local,close)
    if(p.tuck<21){
      const tuck=Math.round(p.tuck)
      blit(layers.head,sw,sh,local,sw,0,tuck)
      // The head descends behind the rim during the bite.
      for(let y=36;y<sh;y++) local.fill(0,y*sw*4,(y+1)*sw*4)
    }
    if(close<.40) warpCanopy(layers.lid,local,close)
  }
  blit(layers.body,sw,sh,local,sw,0,0)
  if(p.tuck<7 && close<.34) blit(layers.hands,sw,sh,local,sw,0,0)
  else restoreCoveredRim(local)
  if(close>=.40) drawClosedLid(local,close)
  return local
}
function render(p){
  const local=skinComposite(p)
  const frame=Buffer.alloc(width*height*4)
  const angle=p.tilt*Math.PI/180
  const cos=Math.cos(angle),sin=Math.sin(angle)
  const px=24, py=52
  for(let y=0;y<height;y++) for(let x=0;x<width;x++){
    const dx=x-ox-p.shift-px,dy=y-oy+p.lift-py
    const sx=Math.round(px+dx*cos+dy*sin),sy=Math.round(py-dx*sin+dy*cos)
    if(sx<0||sx>=sw||sy<0||sy>=sh) continue
    const i=(sy*sw+sx)*4
    if(local[i+3]) pixel(frame,width,x,y,local.subarray(i,i+4))
  }
  return frame
}
function at(k,stops,n){
  const i=stops.findIndex(stop=>stop>=n)
  if(stops[i]===n) return k[i]
  const t=(n-stops[i-1])/(stops[i]-stops[i-1])
  return Object.fromEntries(Object.keys(neutral).map(prop=>[prop,k[i-1][prop]+(k[i][prop]-k[i-1][prop])*t]))
}
function impactFx(n){
  const fx=Buffer.alloc(width*height*4)
  if(n!==5 && n!==6) return fx
  const bright=[255,228,156,255]
  const gold=[224,157,68,255]
  const x=55,y=40
  if(n===5){
    box(fx,width,x-1,y,x+2,y,bright)
    box(fx,width,x,y-2,x,y+2,bright)
    pixel(fx,width,x+3,y-2,gold)
    pixel(fx,width,x+4,y+2,gold)
  }else{
    pixel(fx,width,x+4,y-3,gold)
    pixel(fx,width,x+4,y+3,gold)
  }
  return fx
}
function pixelStrings(buf){
  const pal=[[42,10,31],[80,23,50],[126,36,73],[105,24,57],[217,169,64],[239,190,94],[164,112,49],[255,228,156],[224,157,68]]
  for(let i=0;i<source.length;i+=4){
    if(!source[i+3]) continue
    const color=[source[i],source[i+1],source[i+2]]
    if(!pal.some(c=>c.reduce((sum,v,j)=>sum+(v-color[j])**2,0)<14**2)) pal.push(color)
  }
  assert.ok(pal.length<255)
  const hex=pal.map(c=>'#'+Buffer.from(c).toString('hex'))
  return Array.from({length:width*height},(_,i)=>{
    if(!buf[i*4+3]) return null
    let best=0,min=Infinity
    for(let j=0;j<pal.length;j++){
      const d=pal[j].reduce((sum,v,k)=>sum+(v-buf[i*4+k])**2,0)
      if(d<min){min=d;best=j}
    }
    return hex[best]
  })
}
function toHtml(images){
  const labels={idle:'대기',move:'이동',attack:'공격'}
  const cards=Object.keys(labels).map(name=>'<article><h2>'+labels[name]+'</h2><img width="264" height="248" alt="'+labels[name]+'" src="data:image/gif;base64,'+images[name]+'"></article>').join('')
  return '<!doctype html><html lang="ko"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>미믹 스프라이트</title><style>body{background:#171222;color:#f9e5ef;font:16px system-ui;margin:32px}main{display:flex;flex-wrap:wrap;gap:18px}article{background:#271c36;border:1px solid #4b375d;border-radius:12px;padding:14px}h2{font-size:16px;margin:0}img{image-rendering:pixelated;max-width:100%;height:auto}</style><h1>미믹 스프라이트</h1><main>'+cards+'</main></html>'
}
if(process.argv[2]==='keys'){
  for(const [name,poses] of Object.entries(keys)) layerSheet(poses.map(render),name+'-keyposes.png',3)
  const previews=Object.values(layers).map(layer=>{const out=Buffer.alloc(width*height*4);blit(layer,sw,sh,out,width,ox,oy);return out})
  layerSheet(previews,'parts.png',3)
  const filled=Buffer.alloc(source.length)
  fillInterior(filled,0)
  const interior=Buffer.alloc(width*height*4)
  blit(filled,sw,sh,interior,width,ox,oy)
  layerSheet([previews[0],interior,render(keys.idle[1])],'underpaint.png',3)
  const anchor=Buffer.alloc(width*height*4)
  blit(source,sw,sh,anchor,width,ox,oy)
  assert.deepEqual(render(keys.idle[0]),anchor)
  console.log('Key poses, layers and exact neutral anchor verified.')
}else if(process.argv[2]==='frames'){
  const gifs={}
  for(const [name,poses] of Object.entries(keys)){
    const t=timing[name]
    const count=t.stops.at(-1)+(t.loop?0:1)
    const frames=Array.from({length:count},(_,n)=>render(at(poses,t.stops,n)))
    assert.deepEqual(frames[0],render(poses[0]))
    for(const [i,k] of t.stops.entries()) if(k<count) assert.deepEqual(frames[k],render(poses[i]))
    layerSheet(frames,name+'-sheet.png')
    let preview=frames
    if(name==='attack'){
      const fx=frames.map((_,n)=>impactFx(n))
      layerSheet(fx,'attack-fx-sheet.png')
      preview=frames.map((frame,n)=>{const copy=Buffer.from(frame);blit(fx[n],width,height,copy,width,0,0);return copy})
      preview.splice(6,0,preview[5])
      preview.push(...Array(8).fill(preview.at(-1)))
    }
    const gif=encodeGif(preview.map(pixelStrings),width,height,3,false,t.ms)
    writeFileSync(name+'.gif',gif)
    gifs[name]=gif.toString('base64')
  }
  writeFileSync('preview.html',toHtml(gifs))
  console.log('Frames checked against their authored keys. Main sheets and separate impact FX written.')
}
