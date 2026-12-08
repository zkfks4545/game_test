import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import assert from 'node:assert/strict'
import { queenWalk } from './walk-rig.mjs'
import { writePng } from '../../scripts/pixel-io.mjs'

process.chdir(fileURLToPath(new URL('.', import.meta.url)))

const resolution = 1.41
const W = 152
const H = 141
const length = W * H
const jointNames = [
  'crown','horn','eye','neck','chest','hip','shoulder','elbow','hand',
  'castShoulder','castElbow','palm','hairRoot','hairTip','capeRoot','capeTip',
  'nearHip','nearKnee','nearAnkle','nearToe','farHip','farKnee','farAnkle','farToe',
]
const jointRows = {
  neutral:      [[56,9],[34,15],[58,27],[58,35],[58,45],[57,56],[46,38],[45,46],[52,51],[64,39],[63,47],[72,39],[39,33],[28,49],[42,49],[31,77],[51,61],[49,73],[44,85],[44,92],[62,62],[61,74],[61,86],[65,92]],
  contact:      [[56,9],[34,15],[58,27],[58,35],[58,45],[57,55],[47,39],[42,49],[37,59],[64,41],[64,47],[73,45],[39,33],[28,49],[44,50],[23,78],[55,62],[64,72],[72,85],[77,92],[50,64],[43,74],[34,85],[35,92]],
  passing:      [[56,10],[34,16],[58,28],[58,36],[58,46],[57,56],[46,39],[43,50],[42,61],[64,41],[65,50],[70,59],[39,34],[28,50],[43,51],[25,79],[55,61],[63,68],[59,76],[60,84],[52,63],[52,73],[52,86],[56,92]],
  'contact-back': [[56,9],[34,15],[58,27],[58,35],[58,45],[57,55],[46,39],[42,49],[37,57],[64,41],[66,45],[74,44],[39,33],[28,49],[44,50],[24,78],[52,62],[46,73],[31,85],[34,92],[61,62],[64,71],[73,85],[77,92]],
  'passing-back': [[56,10],[34,16],[58,28],[58,36],[58,46],[57,56],[46,39],[43,49],[40,57],[64,41],[66,44],[75,42],[39,34],[28,50],[43,51],[26,78],[55,62],[57,74],[54,87],[58,92],[54,64],[53,70],[44,76],[43,83]],
  gather:  [[79,13],[52,25],[81,39],[82,50],[85,59],[82,76],[65,55],[59,66],[73,73],[92,57],[96,65],[101,55],[57,51],[41,72],[61,69],[39,110],[71,86],[65,100],[56,119],[56,130],[85,88],[86,103],[89,120],[94,130]].map(p=>p.map(v=>v/resolution)),
  release: [[79,16],[52,28],[82,39],[83,50],[82,60],[84,76],[67,60],[60,70],[70,79],[96,54],[109,51],[129,49],[58,52],[29,62],[65,66],[10,86],[73,89],[69,102],[62,120],[60,130],[94,89],[91,106],[95,121],[101,130]].map(p=>p.map(v=>v/resolution)),
}

const edges={
  head:['crown','horn','eye','neck'],
  hair:['neck','hairRoot','hairTip'],
  cape:['capeRoot','capeTip','hip'],
  torso:['neck','chest','hip','shoulder','castShoulder'],
  nearArm:['shoulder','elbow','hand'],
  castArm:['castShoulder','castElbow','palm'],
  nearLeg:['nearHip','nearKnee','nearAnkle','nearToe'],
  farLeg:['farHip','farKnee','farAnkle','farToe'],
}
const partColors={
  head:[213,169,239],hair:[154,107,229],cape:[166,56,115],torso:[231,162,69],
  nearArm:[239,106,111],castArm:[90,221,236],nearLeg:[116,211,146],farLeg:[96,132,236],
}
const parts=Object.keys(edges)
const fixedColors=[
  // Outer line, garment fold, plum armor, and horn.
  '1c0c18','2d1731','3b2245','512955','633061','794477',
  // Cape fabric.
  '47142d','681b3e','8f254d','b83e63',
  // Cool silver hair and iris.
  '593764','77538d','9672ae','bb96d0','dfbfe8','f2dcf3','fff3e7',
  '713169','a650a0','de88cb',
  // Warm flesh, lips, and shadow between limbs.
  '80344e','b05b6d','dc8b88','f4ad9c','ffd0b4',
  // Dull gold, then crisp metal glints.
  '7b4a38','a76b48','cc8950','edac5d','ffd17d','ffedab',
].map(hex=>[0,2,4].map(offset=>Number.parseInt(hex.slice(offset,offset+2),16)))
const originals=Object.fromEntries(Object.keys(jointRows).map(name=>[name,readFileSync(name+(['gather','release'].includes(name)?'-reference':'')+'.queen.rgba')]))
function distance(c,r,g,b){return (c[0]-r)**2+(c[1]-g)**2+(c[2]-b)**2}
function closest(r,g,b){
  let best=0, d=Infinity
  for(let i=0;i<fixedColors.length;i++){
    const value=distance(fixedColors[i],r,g,b)
    if(value<d){best=i;d=value}
  }
  return [best,d]
}
const rgb=(src,i)=>[src[4*i],src[4*i+1],src[4*i+2]]
function classify(raw,p,x,y){
  const [r,g,b]=rgb(raw,y*W+x)
  x/=resolution
  y/=resolution
  const saturatedWine=r>g*1.55 && r>b*1.25 && r>56 && r<166
  const hairTone=(b>r*.93 && g>65 && b>g+13) || (r>150 && Math.abs(b-r)<37 && b>g+8)
  if(y<32) return 'head'
  if(y<p.hip[1]+3 && x<p.chest[0]-9 && (hairTone || x<32)) return 'hair'
  if(y>=p.hip[1]+7){
    const near=chainDistance([x,y],edges.nearLeg,p)
    const far=chainDistance([x,y],edges.farLeg,p)
    if(saturatedWine || (Math.min(near,far)>7 && x<p.hip[0]+5 && y<=83)) return 'cape'
    return near<=far?'nearLeg':'farLeg'
  }
  if(x<p.hip[0]-9 && ((saturatedWine && y>40)||x<p.capeRoot[0]-4)) return 'cape'
  const near=chainDistance([x,y],edges.nearArm,p),cast=chainDistance([x,y],edges.castArm,p)
  if(x>=p.chest[0]+5 && cast<7 && y<61) return 'castArm'
  if(x<p.chest[0]-4 && y>36 && near<5) return 'nearArm'
  if(y<=40 && x<p.neck[0]+3 && hairTone) return 'hair'
  return 'torso'
}
function chainDistance(v,chain,points){
  let best=Infinity
  for(let k=1;k<chain.length;k++){
    const a=points[chain[k-1]],b=points[chain[k]]
    const dx=b[0]-a[0],dy=b[1]-a[1]
    const t=Math.min(1,Math.max(0,((v[0]-a[0])*dx+(v[1]-a[1])*dy)/(dx*dx+dy*dy||1)))
    best=Math.min(best,Math.hypot(v[0]-a[0]-t*dx,v[1]-a[1]-t*dy))
  }
  return best
}
function cleanColorIslands(frame){
  const out=Buffer.from(frame)
  for(let y=1;y<H-1;y++)for(let x=1;x<W-1;x++){
    const i=y*W+x,k=i*4
    if(!frame[k+3])continue
    const around=[i-1,i+1,i-W,i+W]
    if(around.some(n=>!frame[n*4+3]))continue
    const rgbAt=n=>frame.readUIntBE(n*4,3)
    const color=rgbAt(i)
    const neighbors=around.map(rgbAt)
    if(neighbors.filter(n=>n===neighbors[0]).length<3 || neighbors.includes(color))continue
    const j=around[0]
    const [r,g,b]=rgb(frame,i)
    if(distance(rgb(frame,j),r,g,b)>32**2)continue
    frame.copy(out,k,j*4,j*4+4)
  }
  return out
}
const poses={}
for(const [id,raw] of Object.entries(originals)){
  const layout=Object.fromEntries(jointNames.map((name,i)=>[name,jointRows[id][i]]))
  const points=Object.fromEntries(Object.entries(layout).map(([name,point])=>[name,point.map(v=>Math.round(v*resolution))]))
  const frame=Buffer.alloc(raw.length)
  const map=new Int8Array(length).fill(-1)
  for(let y=0;y<H;y++)for(let x=0;x<W;x++){
    const i=y*W+x
    if(!raw[i*4+3]) continue
    map[i]=parts.indexOf(classify(raw,layout,x,y))
    const ci=closest(...rgb(raw,i))[0]
    frame.set([...fixedColors[ci],255],i*4)
  }
  poses[id]={points,frame:cleanColorIslands(frame),map}
}
const mix=(a,b,t)=>a+(b-a)*t
const interpolate=(a,b,t)=>Object.fromEntries(jointNames.map(n=>[n,a[n].map((v,i)=>mix(v,b[n][i],t))]))
function localPoint(target,x,y,from,to,chain){
  let dx=0,dy=0,weight=0
  for(const n of chain){
    const [tx,ty]=target[n]
    const w=1/(Math.pow((tx-x)**2+(ty-y)**2+12,1.55))
    dx+=(from[n][0]-to[n][0])*w
    dy+=(from[n][1]-to[n][1])*w
    weight+=w
  }
  return [dx/weight,dy/weight]
}
function sample(frame,x,y){
  x=Math.round(x);y=Math.round(y)
  if(x<0||y<0||x>=W||y>=H) return -1
  const p=y*W+x
  return frame[p*4+3]?p:-1
}
const torsoChain=[...edges.torso,'capeRoot','hairRoot']
function preferredPart(x,y,target){
  if(y<32*resolution)return 'head'
  if(y>=target.hip[1]+6*resolution){
    const near=chainDistance([x,y],edges.nearLeg,target)
    const far=chainDistance([x,y],edges.farLeg,target)
    if(Math.min(near,far)>8*resolution && x<target.hip[0]+6*resolution && y<83*resolution) return 'cape'
    return near<=far?'nearLeg':'farLeg'
  }
  const near=chainDistance([x,y],edges.nearArm,target)
  const far=chainDistance([x,y],edges.castArm,target)
  if(x>=target.chest[0]+4*resolution && far<=9*resolution)return 'castArm'
  if(x<=target.chest[0]-6*resolution && near<=7*resolution && y>36*resolution)return 'nearArm'
  if(x<target.chest[0]-10*resolution && y<56*resolution)return 'hair'
  if(x<target.hip[0]-10*resolution && y>46*resolution)return 'cape'
  return 'torso'
}
const skinShadow=[220,139,136,255],plumShadow=[59,34,69,255],wineShadow=[104,27,62,255]
function underpaint(frame, map, points){
  const out=Buffer.alloc(frame.length)
  const seams=[
    {point:points.neck, rx:3, ry:3, color:skinShadow, donors:['head','hair','torso']},
    {point:points.shoulder,rx:4,ry:3,color:plumShadow,donors:['torso','nearArm','hair']},
    {point:points.castShoulder,rx:3,ry:3,color:plumShadow,donors:['torso','castArm']},
    {point:points.hip,rx:6,ry:4,color:wineShadow,donors:['torso','cape','nearLeg','farLeg']},
    {point:points.nearKnee,rx:3,ry:3,color:plumShadow,donors:['nearLeg']},
    {point:points.farKnee,rx:3,ry:3,color:plumShadow,donors:['farLeg']},
  ]
  for(const {point:[cx,cy],rx:sourceRx,ry:sourceRy,color,donors} of seams){
    const rx=Math.round(sourceRx*resolution),ry=Math.round(sourceRy*resolution)
    for(let y=cy-ry;y<=cy+ry;y++)for(let x=cx-rx;x<=cx+rx;x++){
      if(((x-cx)/rx)**2+((y-cy)/ry)**2>1)continue
      const i=y*W+x
      if(map[i]>=0 && !donors.includes(parts[map[i]])) continue
      out.set(color,i*4)
    }
  }
  return out
}
for(const p of Object.values(poses))p.fill=underpaint(p.frame,p.map,p.points)

function connectedSilhouette(frame){
  const seen=new Uint8Array(length)
  let largest=[]
  for(let seed=0;seed<length;seed++){
    if(seen[seed]||!frame[4*seed+3])continue
    const component=[seed]
    seen[seed]=1
    for(let i=0;i<component.length;i++){
      const at=component[i],x=at%W,y=Math.floor(at/W)
      for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){
        if(x+dx<0||x+dx>=W||y+dy<0||y+dy>=H)continue
        const next=at+dy*W+dx
        if(seen[next]||!frame[4*next+3])continue
        seen[next]=1
        component.push(next)
      }
    }
    if(component.length>largest.length)largest=component
  }
  const result=Buffer.alloc(frame.length)
  for(const i of largest)frame.copy(result,i*4,i*4,i*4+4)
  return result
}
function morph(first,last,t){
  if(t===0)return first.frame
  if(t===1)return last.frame
  const target=interpolate(first.points,last.points,t)
  const donor=t<=.5?first:last
  const other=t<=.5?last:first
  const frame=Buffer.alloc(length*4)
  for(let y=0;y<H;y++)for(let x=0;x<W;x++){
    const part=preferredPart(x,y,target)
    const chain=edges[part]
    let [dx,dy]=localPoint(target,x,y,donor.points,target,chain)
    let idx=sample(donor.frame,x+dx,y+dy)
    if(idx>=0 && donor.map[idx]!==parts.indexOf(part)){
      const own=parts[donor.map[idx]]
      const [ax,ay]=localPoint(target,x,y,donor.points,target,edges[own])
      const q=sample(donor.frame,x+ax,y+ay)
      if(q>=0&&donor.map[q]===donor.map[idx]) idx=q
    }
    const i=(y*W+x)*4
    if(idx>=0) donor.frame.copy(frame,i,idx*4,idx*4+4)
    else {
      const [ax,ay]=localPoint(target,x,y,other.points,target,chain)
      const q=sample(other.frame,x+ax,y+ay)
      const f=sample(donor.fill,x+dx,y+dy)
      if(q>=0 && f>=0 && other.map[q]===parts.indexOf(part)){
        other.frame.copy(frame,i,q*4,q*4+4)
      }else if(f>=0 && ['torso','nearArm','castArm','nearLeg','farLeg'].includes(part)){
        donor.fill.copy(frame,i,f*4,f*4+4)
      }
    }
  }
  return connectedSilhouette(frame)
}
function breathe(frame,amount){
  if(amount===0)return frame
  const out=Buffer.alloc(frame.length)
  for(let y=0;y<H;y++)for(let x=0;x<W;x++){
    const ux=x/resolution,uy=y/resolution
    const gain=uy<31?1:uy<60?(60-uy)/29:0
    const bob=amount*gain*resolution
    const sway=ux<40&&uy>32&&uy<81 ? Math.round(amount*(40-ux)/28*resolution) : 0
    const i=sample(frame,x-sway,y-bob)
    if(i>=0)frame.copy(out,(y*W+x)*4,i*4,i*4+4)
  }
  return out
}
const idleKeys=[poses.neutral.frame,breathe(poses.neutral.frame,1),breathe(poses.neutral.frame,2)]
const attackKeys=['neutral','gather','release','gather','neutral']
const walkKeys=['contact','passing','contact-back','passing-back']
const sheet=(frames,scale=1)=>{
  const width=W*frames.length*scale,height=H*scale,data=Buffer.alloc(width*height*4)
  frames.forEach((frame,n)=>{
    for(let y=0;y<H;y++)for(let x=0;x<W;x++){
      const i=(y*W+x)*4
      for(let dy=0;dy<scale;dy++)for(let dx=0;dx<scale;dx++){
        const j=((n*W+x)*scale+dx+(y*scale+dy)*width)*4
        frame.copy(data,j,i,i+4)
      }
    }
  })
  return {width,height,data}
}
function output(name,frames,scale=1){
  const {width,height,data}=sheet(frames,scale)
  writePng(name+'.png',width,height,data)
}
function partReview(p,onlyBack=false){
  const out=Buffer.alloc(p.frame.length)
  for(let i=0;i<length;i++){
    const part=parts[p.map[i]]
    if(!part)continue
    if(onlyBack && !['cape','hair','torso'].includes(part)) continue
    const color=onlyBack?rgb(p.frame,i):partColors[part]
    out.set([...color,255],i*4)
  }
  return out
}
function over(dst,src){
  const result=Buffer.from(dst)
  for(let i=0;i<length;i++) if(src[i*4+3])src.copy(result,i*4,i*4,i*4+4)
  return result
}
function runKeys(){
  output('idle-keys',idleKeys,3)
  output('walk-keys',walkKeys.map(n=>poses[n].frame),2)
  output('attack-keys',['neutral','gather','release'].map(n=>poses[n].frame),3)
  output('parts',['contact','passing-back','gather','release'].map(n=>partReview(poses[n])),2)
  const p=poses.release
  const raw=partReview(p,true)
  output('underpaint',[raw,over(p.fill,raw),p.frame],3)
  for(const [name,p] of Object.entries(poses)){
    assert.equal(p.map.filter(i=>i>=0).length, p.frame.filter((v,i)=>i%4===3&&v===255).length,name)
  }
}
function hoverOrb([palmX,palmY],n){
  const frame=Buffer.alloc(length*4)
  const cx=palmX+[0,1,1,1,0,-1,-1,-1][n]
  const cy=palmY-12+[0,-1,-2,-1,0,1,2,1][n]
  const violet=[91,33,143,255], purple=[157,72,218,255], pink=[219,120,250,255], shine=[255,221,255,255]
  const put=(x,y,c)=>frame.set(c,((cy+y)*W+cx+x)*4)
  // Two stepped rings and an off-center highlight give the little orb a readable silhouette.
  for(let y=-5;y<=5;y++)for(let x=-5;x<=5;x++){
    const distance=x*x+y*y
    if(distance>29)continue
    put(x,y,distance>21?violet:distance>12?purple:pink)
  }
  for(const [x,y] of [[-2,-2],[-1,-2],[-1,-1],[0,-2],[0,-1]])put(x,y,shine)
  for(const [x,y] of n%2?[[5,-5],[-6,2],[2,7]]:[[-5,-5],[7,1],[-2,7]])put(x,y,pink)
  return frame
}
const fxW=216
function makeFx(n){
  const b=Buffer.alloc(fxW*H*4)
  if(n<6||n>9)return b
  const violet=[108,42,189,255],purple=[172,79,247,255],pink=[244,143,255,255],white=[255,234,255,255]
  const [px,py]=poses.release.points.palm
  const cx=px+[6,22,43,64][n-6],cy=py
  const dot=(x,y,c)=>{
    if(x<0||x>=fxW||y<0||y>=H)return
    b.set(c,(y*fxW+x)*4)
  }
  const stroke=(x0,y0,x1,y1,c)=>{
    const steps=Math.max(Math.abs(x1-x0),Math.abs(y1-y0))
    for(let i=0;i<=steps;i++)dot(Math.round(x0+(x1-x0)*i/steps),Math.round(y0+(y1-y0)*i/steps),c)
  }
  const orb=(rx,ry,c)=>{
    for(let y=-ry;y<=ry;y++)for(let x=-rx;x<=rx;x++){
      if((x/rx)**2+(y/ry)**2<=1)dot(cx+x,cy+y,c)
    }
  }
  const tail=[14,21,23,20][n-6]
  for(let y=-7;y<=7;y++){
    const span=tail-Math.floor(Math.abs(y)*tail/9)
    stroke(cx-span,cy+y,cx+6,cy+y,violet)
  }
  for(const dy of [-4,-2,0,2,4])stroke(cx-tail+Math.abs(dy)*2,cy+dy,cx+6,cy+dy,purple)
  for(const dy of [-1,0,1])stroke(cx-tail+5,cy+dy,cx+5,cy+dy,pink)
  orb(12,9,purple)
  orb(9,6,pink)
  orb(6,4,white)
  if(n===6){
    for(const [x,y] of [[10,-17],[7,-11],[10,13],[11,18]]){
      stroke(cx-6,cy,cx+x,cy+y,pink)
      stroke(cx-6,cy,cx+x-1,cy+y*.64|0,white)
    }
    for(const [x,y] of [[-5,-13],[2,15],[14,-10],[15,10],[-9,7],[17,-2]])dot(cx+x,cy+y,white)
  }else{
    for(const [x,y] of [[-13,-9],[-18,7],[-22,-4],[-8,10],[-3,-11]])dot(cx+x,cy+y,pink)
  }
  return b
}
function writeFxSheet(frames){
  const stride=fxW*4, row=stride*frames.length
  const out=Buffer.alloc(row*H)
  for(let y=0;y<H;y++)frames.forEach((frame,i)=>frame.copy(out,y*row+i*stride,y*stride,(y+1)*stride))
  writePng('attack-fx-sheet.png',fxW*frames.length,H,out)
}
const stages={
  idle:{title:'통상',durations:[140,120,130,160,130,120]},
  walk:{title:'이동',durations:[88,82,92,82,88,82,92,82]},
  attack:{title:'공격',durations:[190,75,65,100,55,48,118,55,70,85,420]},
}
function exampleHtml(files){
  const urls=Object.fromEntries(Object.keys(files).map(n=>[n,'data:image/png;base64,'+readFileSync(n+'-sheet.png').toString('base64')]))
  const fx='data:image/png;base64,'+readFileSync('attack-fx-sheet.png').toString('base64')
  const walkFx='data:image/png;base64,'+readFileSync('walk-fx-sheet.png').toString('base64')
  return '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>마왕 전투 스프라이트</title><style>body{margin:30px;background:#191321;color:#f5eaf7;font:16px system-ui}main{display:flex;gap:18px;flex-wrap:wrap}article{padding:14px;border:1px solid #52405f;border-radius:12px;background:#241b32}h2{font-size:16px;margin:0 0 8px}canvas{display:block;background:#312644;image-rendering:pixelated;width:321px;height:299px}button,label{margin:10px 6px 0 0}button,select{padding:5px}</style><h1>마왕 전투 스프라이트</h1><main></main><script>'+ 'const spriteW='+W+', fxW='+fxW+', urls='+JSON.stringify(urls)+', fxUrl='+JSON.stringify(fx)+', walkFxUrl='+JSON.stringify(walkFx)+', stages='+JSON.stringify(stages)+';'+
  'const load=async src=>{const im=new Image();im.src=src;await im.decode();return im};(async()=>{const fx=await load(fxUrl),orb=await load(walkFxUrl);for(const [id,state] of Object.entries(stages)){const main=document.querySelector("main"), a=document.createElement("article");a.innerHTML="<h2>"+state.title+"</h2><canvas width=' + W + ' height=' + H + '></canvas><button type=button>일시정지</button><button type=button>다음 프레임</button><label><input type=checkbox checked>이펙트</label><output></output>";main.append(a);const cvs=a.querySelector("canvas"),ctx=cvs.getContext("2d"),im=await load(urls[id]),[pause,step]=a.querySelectorAll("button"),check=a.querySelector("input");if(id==="idle")check.parentElement.hidden=true;else if(id==="attack"){cvs.width=fxW;cvs.style.width=(321*fxW/spriteW)+"px"};let frame=0,paused=false,last=performance.now();function draw(){ctx.clearRect(0,0,cvs.width,cvs.height);ctx.drawImage(im,frame*spriteW,0,spriteW,cvs.height,0,0,spriteW,cvs.height);if(id==="attack"&&check.checked)ctx.drawImage(fx,frame*fxW,0,fxW,cvs.height,0,0,fxW,cvs.height);if(id==="walk"&&check.checked)ctx.drawImage(orb,frame*spriteW,0,spriteW,cvs.height,0,0,spriteW,cvs.height);a.querySelector("output").value=(frame+1)+" / "+state.durations.length}function tick(now){if(!paused&&now-last>=state.durations[frame]){frame=(frame+1)%state.durations.length;last=now;draw()}requestAnimationFrame(tick)}pause.onclick=()=>{paused=!paused;pause.textContent=paused?"재생":"일시정지";last=performance.now()};step.onclick=()=>{paused=true;pause.textContent="재생";frame=(frame+1)%state.durations.length;draw()};check.onchange=draw;draw();requestAnimationFrame(tick)}})();</script>'
}
function runFrames(){
  const i=poses.neutral.frame
  const walking=queenWalk(poses['contact-back'].frame)
  const walk=walking.frames.map(connectedSilhouette)
  const orbFrames=walking.palms.map(hoverOrb)
  const cast=attackKeys.map(n=>poses[n])
  const returnKey=morph(cast[2],cast[3],.62)
  const attack=[cast[0].frame,morph(cast[0],cast[1],.37),morph(cast[0],cast[1],.74),cast[1].frame,morph(cast[1],cast[2],.35),morph(cast[1],cast[2],.73),cast[2].frame,morph(cast[2],cast[3],.29),returnKey,morph(cast[3],cast[4],.67),cast[4].frame]
  const idle=[i,breathe(i,1),breathe(i,2),breathe(i,2),breathe(i,1),i]
  const files={idle,walk,attack}
  for(const [name,frames] of Object.entries(files)){
    assert.equal(frames.length,stages[name].durations.length)
    output(name+'-sheet',frames)
  }
  assert.equal(walk.length,8)
  for(const [i,n] of [[0,'neutral'],[3,'gather'],[6,'release'],[10,'neutral']])assert.deepEqual(attack[i],poses[n].frame)
  assert.deepEqual(idle[0],poses.neutral.frame)
  writeFxSheet(attack.map((_,n)=>makeFx(n)))
  output('walk-fx-sheet',orbFrames)
  output('walk-orb-preview',walk.map((frame,n)=>over(frame,orbFrames[n])))
  writeFileSync('preview.html',exampleHtml(files),'utf8')
  console.log('Idle anchor, locomotion/contact keys, release key and frame counts verified.')
}
if(process.argv[2]==='keys')runKeys()
else if(process.argv[2]==='attack-keys'){
  output('attack-keys',['neutral','gather','release'].map(n=>poses[n].frame),2)
  output('attack-parts',['gather','release'].map(n=>partReview(poses[n])),2)
  const p=poses.release
  const raw=partReview(p,true)
  output('attack-underpaint',[raw,over(p.fill,raw),p.frame],2)
}
else if(process.argv[2]==='walk-keys'){
  const {parts,frames}=queenWalk(poses['contact-back'].frame)
  output('walk-rig-parts',[parts.torso,parts.cape,parts.filledCape,parts.nearRaw,parts.near,parts.farRaw,parts.far],2)
  output('walk-keys',[frames[0],frames[2],frames[4],frames[6]].map(connectedSilhouette),2)
}
else if(process.argv[2]==='frames')runFrames()