import {buildAnimA,buildAnimB,makeImg,drawPixels} from './build-walk-anims.mjs'
import {werecatRig} from '../../src/art/werecat-rig.ts'
import {frame,W,H,floor,dir,saveTimed,drawClaw} from './attack-tools.mjs'
import {writePng} from '../../scripts/pixel-io.mjs'
// Shoulder-relative elbow and wrist paths, in facing direction.
function attack(spec,b){
 const r=spec.partmapRigs[0]
 const path=b?[
 [0,0,-10,-4,-19,-2],[-4,0,-11,-5,-21,-8],[-6,0,-9,-7,-16,-15],
 [5,-6,2,-9,11,-16],[18,-4,12,-3,24,-6],[20,0,12,4,23,10],
 [20,0,7,9,16,17],[12,-4,0,10,5,19],[4,-3,-7,5,-14,11],[0,0,-10,-3,-19,1]
 ]:[
 [0,0,-10,0,-15,9],[-3,0,-11,-2,-20,1],[-5,0,-10,-6,-17,-14],
 [3,-5,2,-10,10,-18],[13,-3,12,-4,23,-10],[16,0,12,2,24,5],
 [16,0,9,8,17,17],[10,-4,2,11,7,21],[3,-2,-6,8,-8,18],[0,0,-10,1,-14,11]
 ]
 return path.map(([x,y,u,v,m,n],i)=>{
 const dip=[0,2,4,0,0,1,3,2,1,0][i]
 const parts={armNear:{dx:150},head:{dy:dip,dx:[0,1,2,0,-2,-2,-1,0,0,0][i]},
 body:{dy:dip},armFar:{dy:dip,rot:[0,12,18,3,-14,-23,-18,-9,0,0][i]},
 tail:{dy:dip,rot:[0,-9,-17,-10,5,10,0,-12,-7,0][i]},
 legBack:{rot:[0,4,6,-10,-11,-8,-5,0,0,0][i]},legFront:{rot:[0,-3,-5,-8,4,0,0,-9,-6,0][i]}}
 const a=frame(r,{parts},x,y)
 const sx=48+x+(b?4:3),sy=floor-r.h+1+y+dip+(b?23:29)
 drawClaw(a,sx,sy,u,v,m,n,i,b)
 return a
 })
}
const specs=[buildAnimA(),buildAnimB()]
const old=werecatRig.animation('attack').poses.flatMap(pose=>Array(2).fill(frame(werecatRig,pose,0,0)))
const clips=[old,...specs.map((s,i)=>attack(s,i))]
const sheet=makeImg(W*5*2,H*4*2)
clips.slice(1).forEach((clip,k)=>clip.forEach((a,i)=>drawPixels(sheet,a,W,H,i%5*W*2,(2*k+Math.floor(i/5))*H*2,2)))
writePng(dir+'attack-review.png',sheet.W,sheet.H,sheet.buf)
// Keep the reference at 100 ms per pose. F3–F6 swing twice as fast.
// Hold the recovered pose for the saved 100 ms to keep the loop in sync.
const delays=[50,50,50,20,30,30,20,50,50,50,100]
let elapsed=0
const combined=delays.map((ms,i)=>{
 const reference=old[Math.floor(elapsed/100)*2]
 elapsed+=ms
 const row=[reference,...clips.slice(1).map(c=>c[Math.min(i,9)])]
 return Array.from({length:H},(_,y)=>row.flatMap(c=>c.slice(y*W,y*W+W))).flat()
})
saveTimed('attack-review.gif',combined,delays)
function align(px,w,ground){
 const out=Array(W*H).fill(null)
 px.forEach((c,i)=>{if(c)out[(floor-ground+Math.floor(i/w))*W+48+Math.floor(w/2)-1-i%w]=c})
 return out
}
const walk=werecatRig.animation('walk').poses.flatMap(pose=>Array(2).fill(frame(werecatRig,pose,0,0)))
const runs=[walk,...specs.map(s=>s.frames.map(f=>align(f,s.fw,s.groundRow)))]
const sequence=[]
for(let i=0;i<8;i++){
 const run=runs.map(r=>r[i])
 const row=Array.from({length:H},(_,y)=>run.flatMap(c=>c.slice(y*W,y*W+W))).flat()
 sequence.push(row)
}
// One full idle loop for reviewing the stance; actual idle time depends on attack readiness.
const idle=werecatRig.animation('idle')
const neutral=idle.poses.map(pose=>{
 const px=frame(werecatRig,pose,0,0)
 return Array.from({length:H},(_,y)=>{
   const row=px.slice(y*W,y*W+W)
   return [...row,...row,...row]
 }).flat()
})
sequence.push(...neutral,...combined,neutral[0])
saveTimed('attack-transition.gif',sequence,[
 ...Array(8).fill(80),...neutral.map(()=>idle.frameMs),...delays,idle.frameMs
])
const duel=[...neutral,...combined,neutral[0]]
const timing=[...neutral.map(()=>idle.frameMs),...delays,idle.frameMs]
saveTimed('idle-strike.gif',duel,timing)
saveTimed('idle-strike-slow.gif',duel,timing.map(ms=>ms*2))
