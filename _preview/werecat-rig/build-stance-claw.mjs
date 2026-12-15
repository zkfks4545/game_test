import {werecatRig as rig} from '../../src/art/werecat-rig.ts'
import {frame,W,H,floor,dir,saveTimed,drawClaw} from './attack-tools.mjs'
import {makeImg,drawPixels} from './build-walk-anims.mjs'
import {writePng} from '../../scripts/pixel-io.mjs'
import assert from 'node:assert/strict'

const rest=frame(rig,rig.animation('idle').poses[0],0,0)
// Shift weight between planted feet. Shoulder, elbow and wrist are in facing space.
// torso advance, dip, forward hand rotation, tail, elbow xy, wrist xy
const keys=[
 [-1,1,8,5,-10,5,-10,14],
 [-3,2,18,9,-11,0,-20,-4],
 [1,0,7,4,-5,-9,4,-16],
 [6,-1,-9,-4,11,-5,22,-10],
 [8,0,-16,-9,12,1,24,4],
 [7,2,-12,-12,9,8,17,16],
 [5,2,-6,-8,2,10,8,20],
 [2,1,2,-3,-7,8,-6,17],
]
const poses=[rest,...keys.map(([x,dy,guard,tail,u,v,m,n],k)=>{
 const body={dx:-x,dy}
 const parts={body,head:{dx:-x-Math.round(x/4),dy},
   armFront:{...body,rot:guard},tail:{...body,rot:tail},
   armBack:{dx:rig.frameW*2}}
 const stride={front:{foot:0,hip:-x},back:{foot:0,hip:-x}}
 const px=frame(rig,{parts,stride},0,0)
 drawClaw(px,48+Math.ceil(rig.w/2)-1-26+x,floor-rig.h+1+31+dy,u,v,m,n,k+1)
 return px
}),rest]
const ms=[160,60,60,20,30,30,20,60,60,150]
for(const px of poses) assert.deepEqual(px.slice(floor*W),rest.slice(floor*W))
const sheet=makeImg(W*10,H*4)
poses.forEach((px,i)=>drawPixels(sheet,px,W,H,i%5*W*2,Math.floor(i/5)*H*2,2))
writePng(dir+'stance-claw.png',sheet.W,sheet.H,sheet.buf)
saveTimed('stance-claw.gif',poses,ms,W,4)
saveTimed('stance-claw-slow.gif',poses,ms.map(t=>t*2),W,4)
