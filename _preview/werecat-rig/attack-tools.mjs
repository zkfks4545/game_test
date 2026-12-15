import {werecatRig} from '../../src/art/werecat-rig.ts'
import {werecatPalette as p} from '../../src/art/werecat-source.ts'
import {encodeGif,writePng} from '../../scripts/pixel-io.mjs'
import fs from 'node:fs'
const dir='_preview/werecat-rig/', W=124,H=88, floor=81
function frame(r,pose,x,y){
 const raw=r.render(pose), out=Array(W*H).fill(null)
 const left=48-Math.floor(r.w/2)+x, top=floor-r.h+1+y
 raw.forEach((c,i)=>{
   if(c) out[(top+Math.floor(i/r.frameW)-r.def.pad.top)*W+left+r.w-1-(i%r.frameW-r.def.pad.left)]=c
 })
 return out
}
export {frame,W,H,floor,dir,saveTimed}
export function drawClaw(a,sx,sy,u,v,m,n,i,b=false){
 function stroke(x1,y1,x2,y2,radius,color){
 const len=Math.ceil(Math.hypot(x2-x1,y2-y1)*2)
 for(let j=0;j<=len;j++){
 const cx=Math.round(sx+x1+(x2-x1)*j/len),cy=Math.round(sy+y1+(y2-y1)*j/len)
 for(let h=-Math.floor(radius);h<=radius;h++)for(let k=-Math.floor(radius);k<=radius;k++)
 if(h*h+k*k<=radius*radius)a[(cy+h)*W+cx+k]=color
 }}
 const theta=Math.atan2(n-v,m-u)
 // Sample the tapered silhouette once per pixel so diagonal poses keep the same width.
 function limb(x1,y1,x2,y2,r1,r2,edge,shade,light){
   const dx=x2-x1,dy=y2-y1
   for(let y=Math.min(y1,y2)-4;y<=Math.max(y1,y2)+4;y++)
   for(let x=Math.min(x1,x2)-4;x<=Math.max(x1,x2)+4;x++){
     const t=Math.max(0,Math.min(1,((x-x1)*dx+(y-y1)*dy)/(dx*dx+dy*dy)))
     const rx=x-x1-t*dx,ry=y-y1-t*dy
     if(Math.hypot(rx,ry)<=r1+(r2-r1)*t+edge)
       a[(sy+y)*W+sx+x]=p[edge?0:ry+rx*.45>.55?shade:light]
   }
 }
 const c=Math.cos(theta),s=Math.sin(theta)
 for(const edge of [1,0]){
   limb(0,0,u,v,2.15,1.65,edge,4,5)
   limb(u,v,m,n,1.8,1.35,edge,3,7)
   limb(m,n,m+Math.round(c*3),n+Math.round(s*3),1.6,2.15,edge,6,8)
   for(const d of [-1,0,1]){
     const xx=m+c*4-d*2*s,yy=n+s*4+d*2*c
     stroke(xx,yy,xx+3*Math.cos(theta+d*.18),yy+3*Math.sin(theta+d*.18)+1,edge,p[edge?0:9])
   }
 }
 if(i>=4&&i<=7)for(let lane=0;lane<3;lane++){
 const start=[-1.24,-1.18,-.62,.1][i-4],end=[-.28,.43,1.1,1.27][i-4]
 for(let j=0;j<70;j++){
 const t=j/70,ang=start+t*(end-start),rad=35-lane*4
 const X=Math.cos(ang)*rad,Y=Math.sin(ang)*rad*(b?.67:1)
 stroke(X,Y,X+.2,Y,Math.sin(t*Math.PI)*(i===7?.8:1.7),lane===1||i===7?p[1]:p[9])
 }}
}
function saveTimed(name,frames,times,width=W*3,scale=3){
 const gif=Buffer.from(encodeGif(frames,width,H,scale,false,50))
 let offset=0
 for(const ms of times){
   offset=gif.indexOf(Buffer.from([33,249,4,9,5,0,0,0,44]),offset)
   if(offset<0) throw Error('Missing GIF frame')
   gif.writeUInt16LE(ms/10,offset+4)
   offset+=9
 }
 fs.writeFileSync(dir+name,gif)
}
