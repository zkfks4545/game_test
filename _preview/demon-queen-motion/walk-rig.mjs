const W=152,H=141
const ink=[28,12,24,255], capeMid=[104,27,62,255],capeShadow=[71,20,45,255],plum=[81,41,85,255]
const nearSource=[[68,86],[61,103],[44,120]]
const farSource=[[85,85],[91,102],[101,120]]
const nearStart=84
const nearRows=[
  [66,76],[64,77],[63,77],[62,78],[62,78],[60,77],[60,77],[60,76],
  [59,75],[60,74],[59,74],[59,73],[58,72],[58,71],[57,69],[55,68],
  [54,67],[53,65],[51,64],[51,63],[50,62],[49,60],[48,60],[48,59],
  [47,58],[47,58],[46,57],[44,55],[45,54],[45,53],[44,52],[43,51],
  [42,50],[41,49],[40,48],[40,48],[40,48],[38,48],[38,47],[37,47],
  [36,46],[36,46],[36,46],[36,46],[35,47],[35,49],[35,50],[36,50],[42,50],
]
const farStart=88
const farRows=[
  [83,91],[82,91],[81,92],[80,92],[79,93],[78,93],[80,94],[82,94],
  [83,94],[84,95],[85,95],[86,95],[87,95],[87,95],[87,96],[87,96],
  [87,96],[87,97],[87,97],[88,98],[88,98],[89,98],[90,99],[90,99],
  [91,100],[92,100],[93,101],[94,101],[95,101],[95,103],[96,104],[96,104],
  [96,105],[96,105],[97,105],[98,105],[98,106],[98,107],[98,108],[98,109],
  [98,111],[98,112],[98,112],[98,112],[99,112],
]
const poses=[
  // Contact, weight transfer, passing, and reach. One support boot stays down.
  {lift:0,lean:0,lag:0,near:[[78,102],[89,120]],far:[[76,101],[65,120]],arm:-2},
  {lift:-2,lean:1,lag:-2,near:[[78,105],[84,120]],far:[[74,102],[65,116]],arm:-2},
  {lift:1,lean:1,lag:-1,near:[[76,103],[77,120]],far:[[82,98],[77,111]],arm:0},
  {lift:1,lean:0,lag:1,near:[[71,102],[69,120]],far:[[88,100],[89,115]],arm:2},
  {lift:0,lean:0,lag:2,near:[[68,102],[63,120]],far:[[87,102],[92,120]],arm:2},
  {lift:-2,lean:1,lag:1,near:[[70,101],[65,116]],far:[[87,105],[87,120]],arm:2},
  {lift:1,lean:1,lag:0,near:[[78,98],[74,111]],far:[[84,103],[80,120]],arm:0},
  {lift:1,lean:0,lag:-1,near:[[81,100],[86,115]],far:[[78,102],[72,120]],arm:-2},
]
const alloc=()=>Buffer.alloc(W*H*4)
const at=(x,y)=>4*(y*W+x)
const blank=(x,y)=>x<0||x>=W||y<0||y>=H
const dot=(buffer,x,y,color)=>{
  if(!blank(x,y))buffer.set(color,at(x,y))
}
function stamp(input,out,x,y,dx,dy){
  if(blank(x,y)||blank(dx,dy))return
  const i=at(x,y)
  if(input[i+3])input.copy(out,at(dx,dy),i,i+4)
}
const within=(r,x)=>r&&x>=r[0]&&x<=r[1]
function split(base){
  const parts={torso:alloc(),cape:alloc(),near:alloc(),far:alloc()}
  const fill=alloc()
  for(let y=0;y<H;y++)for(let x=0;x<W;x++){
    const i=at(x,y)
    if(!base[i+3])continue
    const [r,g,b]=base.subarray(i,i+3)
    const wine=r>=65 && r>b*1.25 && g<71
    const bootNear=within(nearRows[y-nearStart],x)
    const bootFar=within(farRows[y-farStart],x)
    const hem=y<=85 || (x<70 && y<=91-(x-59)*.52)
    let part='torso'
    const activeHand=x>=49 && x<=58 && y>=80 && y<=90 && x<=58-(y-81)*.33
    if(activeHand)part='torso'
    else if(bootNear)part='near'
    else if(bootFar)part='far'
    else if(y>=84 && y<=89 && x>=76 && x<=91)part='torso'
    else if(y>=84 && (x<58 || !hem))part='cape'
    else if(y>=64 && y<=88 && x<74 && wine && x<86-(y-63)*1.15)part='cape'
    parts[part].set(base.subarray(i,i+4),i)
    // Carry the dark cloth behind the near thigh where it was occluded in the source.
    if(part==='near' && y>=89 && y<=111 && x<77 && x>=46 && x>63-(y-89)*.7) {
      dot(fill,x,y,(x<=53 && y>=102)?capeShadow:capeMid)
    }
  }
  const filledCape=Buffer.from(fill)
  for(let i=0;i<base.length;i+=4)if(parts.cape[i+3])parts.cape.copy(filledCape,i,i,i+4)
  const nearRaw=Buffer.from(parts.near),farRaw=Buffer.from(parts.far)
  // Reconstruct the hips and upper thigh under the skirt on the leg layer.
  // The visible thigh and stocking pixels always take precedence.
  const nearThigh={
    top:77,
    rows:[[69,74],[67,76],[66,77],[65,78],[64,78],[64,78],[63,78],[63,78],
      [62,77],[62,77],[62,77],[61,77],[61,76],[61,76],[61,74],[61,72]],
    light:[255,208,180,255], mid:[244,173,156,255], shadow:[220,139,136,255],
  }
  const farThigh={
    top:78,
    rows:[[82,87],[80,89],[80,90],[79,91],[79,91],[79,91],[79,91],[80,91],
      [81,91],[81,91],[82,91],[83,90],[84,89]],
    light:[244,173,156,255], mid:[220,139,136,255], shadow:[176,91,109,255],
  }
  for(const [layer,thigh] of [[parts.near,nearThigh],[parts.far,farThigh]]){
    for(const [dy,[left,right]] of thigh.rows.entries()){
      const y=thigh.top+dy
      for(let x=left;x<=right;x++){
        if(layer[at(x,y)+3])continue
        const edge=x===left||x===right
        const tone=edge ? thigh.shadow : dy<4||x<left+3 ? thigh.mid : thigh.light
        dot(layer,x,y,tone)
      }
    }
  }
  return {...parts,filledCape,fill,nearRaw,farRaw}
}
function boneCoords(subject,anchor,joint){
  const dx=joint[0]-anchor[0],dy=joint[1]-anchor[1],length=Math.hypot(dx,dy)
  const ux=dx/length,uy=dy/length
  const x=subject[0]-anchor[0],y=subject[1]-anchor[1]
  return [(x*ux+y*uy)/length,-x*uy+y*ux]
}
function unproject([along,across],a,b){
  const dx=b[0]-a[0],dy=b[1]-a[1],length=Math.hypot(dx,dy)
  return [a[0]+dx*along-dy/length*across,a[1]+dy*along+dx/length*across]
}
function makeLeg(layer,source,target){
  const result=alloc()
  const [hip,knee,ankle]=target
  for(let y=75;y<H;y++)for(let x=28;x<127;x++){
    let src
    if(y>=ankle[1]-1){
      src=[x-ankle[0]+source[2][0],y-ankle[1]+source[2][1]]
      if(src[1]<source[2][1]-1)continue
    }else{
      const above=unproject(boneCoords([x,y],hip,knee),source[0],source[1])
      const below=unproject(boneCoords([x,y],knee,ankle),source[1],source[2])
      const t=Math.max(0,Math.min(1,(y-knee[1]+4)/8))
      src=above.map((v,i)=>v+(below[i]-v)*t)
      if(src[1]>source[2][1])continue
    }
    stamp(layer,result,Math.round(src[0]),Math.round(src[1]),x,y)
  }
  return result
}
function paintLeg(out,layer,under){
  for(let y=75;y<H-1;y++)for(let x=25;x<W-1;x++){
    const i=at(x,y)
    if(!layer[i+3])continue
    const edge=under[i+3] && [i-4,i+4,i-W*4,i+W*4].some(n=>!layer[n+3])
    if(edge && layer[i]>81 && layer[i+1]<119)dot(out,x,y,ink)
    else stamp(layer,out,x,y,x,y)
  }
}
function assemble(parts,pose){
  const out=alloc()
  const near=makeLeg(parts.near,nearSource,[[72+pose.lean,nearSource[0][1]-pose.lift],...pose.near])
  const far=makeLeg(parts.far,farSource,[[82+pose.lean,farSource[0][1]-pose.lift],...pose.far])
  const capeWeight=y=>Math.max(0,Math.min(1,(y-91)/27))
  for(let y=0;y<H;y++){
    let sy=y+pose.lift
    for(let n=0;n<3;n++)sy=y+pose.lift-(pose.lift+pose.lag)*capeWeight(sy)
    const shift=pose.lean+pose.lag*capeWeight(sy)
    for(let x=0;x<W;x++)stamp(parts.filledCape,out,Math.round(x-shift),Math.round(sy),x,y)
  }
  paintLeg(out,far,out)
  const behind=Buffer.from(out)
  paintLeg(out,near,behind)
  for(let y=0;y<H;y++)for(let x=0;x<W;x++){
    const i=at(x,y)
    if(!parts.torso[i+3])continue
    const arm=x<64&&x>47&&y>62&&y<91 ? Math.max(0,Math.min(1,(y-65)/19))*pose.arm :0
    stamp(parts.torso,out,x,y,x+pose.lean+Math.round(arm),y-pose.lift)
  }
  return out
}
export function queenWalk(base){
  const parts=split(base)
  return {parts,frames:poses.map(pose=>assemble(parts,pose)),palms:poses.map(pose=>[103+pose.lean,66-pose.lift])}
}
