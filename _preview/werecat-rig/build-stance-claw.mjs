// Run from project root with Node 26. Same grid and facing as attack-review.
import assert from 'node:assert/strict'
import {Rig} from '../../src/art/rig.ts'
import {werecatRig as rig} from '../../src/art/werecat-rig.ts'
import {frame,W,H,floor,dir,saveTimed} from './attack-tools.mjs'
import {makeImg,drawPixels} from './build-walk-anims.mjs'
import {writePng} from '../../scripts/pixel-io.mjs'

const p = rig.def.palette
// Complete the exposed belt under the resting glove, only on the strike rig.
const strike = new Rig(rig.def)
for (const [y,row] of [[40,'a'],[41,'da'],[42,'ida'],[43,'ihhda'],[44,'ihidd']]) {
  for (const [i,ch] of [...row].entries())
    strike.layers.body[y*rig.w+31+i] = p[ch.charCodeAt(0)-97]
}
const rest = frame(rig, rig.animation('idle').poses[0], 0, 0)
const at = (x,y) => y*W+x
const shoulder = 48 + Math.ceil(rig.w/2)-1-26
const top = floor-rig.h+1

// Extended near arm, including the inside of the elbow and glove cuff.
// Original shoulder (26,31) to elbow (37,36), wrist (34,44).
const upper = [
  '..aaaaa.........',
  '.afffffaaaaaa...',
  'affffffffffffa..',
  'afffffffffffffa.',
  'aeeeffffffffeea.',
  '.aaaeeeeeeeeaa..',
  '....aaaaaaaa....',
]
const glove = [
  '..........afja..',
  '.aaaaaaa.affaa..',
  'ahhhhhhaaifaa...',
  'aihhhhhhiiffja..',
  'aiiihhhhiifaa...',
  '.addiiddadaffa..',
  '...aaaaa...aaja.',
]
function stamp(px,rows,x,y,angle) {
  const c = Math.cos(angle), s = Math.sin(angle)
  for(let j=-16;j<=16;j++) for(let i=-16;i<=16;i++) {
    const ch = rows[3+Math.round(j*c-i*s)]?.[2+Math.round(i*c+j*s)]
    if(ch && ch!=='.') px[at(x+i,y+j)] = p[ch.charCodeAt(0)-97]
  }
}

// Keep the near shoulder attached to the torso as it turns around the belt.
// The original head only translates. Both boots stay planted.
function pose([advance,dip,lean,guard,tail,arm,forearm]) {
  const rad = lean*Math.PI/180
  const x = advance + Math.round(15*Math.sin(rad))
  const y = dip + Math.round(15*(1-Math.cos(rad)))
  const parts = {
    body:{dx:-advance,dy:dip,rot:-lean},
    head:{dx:-x,dy:y+Math.round(Math.max(0,lean-6)/4)}, armFront:{dx:-x,dy:y,rot:guard},
    tail:{dx:-advance,dy:dip,rot:tail},
  }
  const px = frame(strike,{parts,customParts:{armBack() {}}},0,0)
  const sx = shoulder+x, sy = top+31+y
  // The eyes and mouth must match idle before the hand passes in front.
  for(let row=18;row<=26;row++) for(let col=10;col<=21;col++) {
    const i = at(shoulder+26-col,top+row)
    assert.equal(px[i+x+parts.head.dy*W],rest[i])
  }
  const a = arm*Math.PI/180, b = forearm*Math.PI/180
  const ex = sx+Math.round(12*Math.cos(a)), ey = sy+Math.round(12*Math.sin(a))
  stamp(px,upper,sx,sy,a)
  stamp(px,glove,ex,ey,b)
  return {px,sx,sy}
}
const high = [2,0,6,-15,-9,3,12]
const low = [2,2,19,-22,-11,19,25]
// Belt shift, dip, lean, guard, tail, upper arm and forearm angles.
// A carries the hand overhead. B folds into a flatter, lower sweep.
const windup = [[-1,1,-3,8,5,161,92], [-2,1,-5,14,10,184,195]]
const keys = [
  [
    ...windup,
    [-2,1,-6,17,13,210,229], [0,0,0,3,6,-85,-43],
    [1,0,4,-8,0,-21,-24], high, [2,1,5,-10,-11,38,54],
    [1,1,3,-5,-8,76,71], [0,1,0,1,-4,126,93], [0,0,0,3,0,151,66],
  ],
  [
    ...windup,
    [-2,2,5,20,17,217,211], [0,1,9,3,7,-64,-22],
    [2,2,16,-14,-4,-6,-3], low, [2,2,17,-18,-13,35,35],
    [1,1,11,-10,-9,68,61], [0,1,7,-2,-5,119,88], [0,0,3,4,0,149,65],
  ],
]
function trails({sx,sy},i,lowSweep) {
  const fx = Array(W*H).fill(null)
  if(i<5 || i>8) return fx
  const start = [-1.29,-1.15,-.49,.18][i-5] + (lowSweep ? .23 : 0)
  const end = [-.26,.42,1.08,1.29][i-5] + (lowSweep ? .14 : 0)
  for(let lane=0;lane<3;lane++) for(let j=0;j<=96;j++) {
    const t = j/96, angle = start+(end-start)*t
    const thickness = i===8 ? 0 : Math.sin(t*Math.PI)*1.45
    for(let d=-thickness;d<=thickness;d+=.4) {
      const r = 31-3*lane+d
      const x = sx+Math.round(r*Math.cos(angle))
      const y = sy+Math.round(r*Math.sin(angle)*(lowSweep ? .63 : 1) + (lowSweep ? 4 : 0))
      fx[at(x,y)] = p[lane===1 || i===8 ? 1 : 9]
    }
  }
  return fx
}
// First and last frames are the live idle pose, with a pause between cycles.
const ms = [240,70,70,90,40,40,50,50,60,70,80,130]
const clips = keys.map((list,k)=>[{px:rest},...list.map(pose),{px:rest}].map((f,i)=>{
  const fx = trails(f,i,k===1)
  assert.deepEqual(f.px.slice((floor-5)*W),rest.slice((floor-5)*W))
  for(const layer of [f.px,fx]) {
    assert.equal(layer.length,W*H)
    layer.forEach((c,j)=>{
      if(c) assert(j%W>0 && j%W<W-1 && j>=W && j<W*(H-1))
    })
  }
  return {body:f.px,fx,combined:f.px.map((c,j)=>fx[j]??c)}
}))

// Both variants share idle and the first two anticipation frames.
for(let i=0;i<=windup.length;i++) assert.deepEqual(clips[0][i],clips[1][i])

// Runtime starts on preparation frame 1. Contact is the fully extended hand.
const attack = rig.animation('attack')
const live = attack.poses.map(pose=>frame(rig,pose,0,0))
assert.equal(rig.def.windupFrames,5)
assert.equal(live.length,clips[0].length-1)
live.forEach((px,i)=>{
  assert.equal(px.findIndex((c,j)=>c!==clips[0][i+1].combined[j]),-1,'A frame '+(i+1))
})
saveTimed('stance-claw-a.gif',[rest,...live],[210,...live.map(()=>attack.frameMs)],W,4)

function sheet(name,layer,cols,scale,transparent=false) {
  const rows = ms.length/cols
  const img = makeImg(W*cols*scale,H*rows*scale*2)
  if(transparent) img.buf.fill(0)
  clips.forEach((clip,k)=>clip.forEach((f,i)=>
    drawPixels(img,f[layer],W,H,i%cols*W*scale,(k*rows+Math.floor(i/cols))*H*scale,scale)))
  writePng(dir+name+'.png',img.W,img.H,img.buf)
}
sheet('stance-claw','combined',6,2)
sheet('stance-claw-body','body',12,1,true)
sheet('stance-claw-fx','fx',12,1,true)
const pairs = ms.map((_,i)=>Array.from({length:H},(_,y)=>
  clips.flatMap(clip=>clip[i].combined.slice(y*W,(y+1)*W))).flat())
saveTimed('stance-claw.gif',pairs,ms,2*W,3)
saveTimed('stance-claw-slow.gif',pairs,ms.map(t=>t*2),2*W,3)

// Nearest-neighbour playback at battle scale, preserving the common floor.
const scale = rig.def.scale
const width = Math.round(2*W*scale)
const battle = pairs.map(pair=>Array.from({length:width*H},(_,i)=>{
  const y = floor + Math.round((Math.floor(i/width)-floor)/scale)
  return pair[y*2*W+Math.floor((i%width)/scale)] ?? null
}))
saveTimed('stance-claw-battle.gif',battle,ms,width,1)
