function createMapCamera({box,canvas,f,state,bounds,iso,center,output,draw,actions}){
 const {left,top,right,bottom}=bounds
 function world(x,y){
  const u=(x-canvas.clientWidth/2-camera.x)/camera.z/32
  const v=(y-canvas.clientHeight/2-camera.y)/camera.z/16
  return [20+v+u,20+v-u]
 }
 function locate(x,y){
  const [a,b]=world(x,y)
  state.proposal.x=Math.round(a-state.proposal.width/2);state.proposal.y=Math.round(b-state.proposal.height/2)
 }
 function minimumZoom(){
  return Math.max(.75,canvas.clientHeight/1100)
 }
 function zoom(factor,x=canvas.clientWidth/2,y=canvas.clientHeight/2){
  const next=Math.max(minimumZoom(),Math.min(2.4,camera.z*factor))
  const ratio=next/camera.z
  camera.x+=(x-canvas.clientWidth/2-camera.x)*(1-ratio)
  camera.y+=(y-canvas.clientHeight/2-camera.y)*(1-ratio)
  camera.z=next
  draw()
 }
 function bound(){
  camera.z=Math.max(minimumZoom(),camera.z)
  // Clamp in map coordinates, so all four corners can reach the centre.
  const [x,y]=world(canvas.clientWidth/2,canvas.clientHeight/2)
  const [u,v]=iso(Math.max(left-4,Math.min(right+4,x)),Math.max(top-4,Math.min(bottom+4,y)))
  camera.x=-u*camera.z
  camera.y=-v*camera.z
 }
 const fingers=new Map()
 let dragged=false
 canvas.onpointerdown=e=>{
  if(e.button!==0||fingers.size>=2)return
  canvas.setPointerCapture(e.pointerId)
  fingers.set(e.pointerId,[e.offsetX,e.offsetY]);dragged=fingers.size>1
 }
 canvas.onpointermove=e=>{
  if(!fingers.has(e.pointerId))return
  const [x,y]=fingers.get(e.pointerId)
  if(fingers.size>1){
   const [a,b]=fingers.values()
   const before=Math.hypot(a[0]-b[0],a[1]-b[1])
   fingers.set(e.pointerId,[e.offsetX,e.offsetY])
   const [u,v]=fingers.values()
   const after=Math.hypot(u[0]-v[0],u[1]-v[1])
   camera.x+=(u[0]+v[0]-a[0]-b[0])/2
   camera.y+=(u[1]+v[1]-a[1]-b[1])/2
   zoom(before && after?after/before:1,(u[0]+v[0])/2,(u[1]+v[1])/2)
   return
  }
  const dx=e.offsetX-x,dy=e.offsetY-y
  if(!dragged&&Math.hypot(dx,dy)<5)return
  dragged=true;fingers.set(e.pointerId,[e.offsetX,e.offsetY])
  if(state.proposal){
   const {x:oldX,y:oldY}=state.proposal
   locate(e.offsetX,e.offsetY)
   if(oldX!==state.proposal.x||oldY!==state.proposal.y)actions.confirmPlace()
  }
  else{camera.x+=dx;camera.y+=dy;bound();draw()}
 }
 canvas.onpointercancel=canvas.onlostpointercapture=e=>{
  if(fingers.delete(e.pointerId))draw()
 }
 canvas.onpointerup=e=>{
  if(!fingers.has(e.pointerId))return
  fingers.delete(e.pointerId)
  if(dragged){draw();return}
  if(state.proposal){locate(e.offsetX,e.offsetY);actions.confirmPlace();return}
  const [x,y]=world(e.offsetX,e.offsetY)
  const hit=f.buildings.find(b=>x>=b.x&&x<b.x+b.width&&y>=b.y&&y<b.y+b.height)
  if(hit)return actions.select(hit)
  {
   const pointer=f.buildings.find(b=>{
    const [x,y]=center(b)
    const dx=e.offsetX-canvas.clientWidth/2-camera.x-x*camera.z
    const dy=e.offsetY-canvas.clientHeight/2-camera.y-y*camera.z
    return (output[b.kind] && Math.abs(dx)<16 && Math.abs(dy+b.width*19*camera.z+10*Math.min(1,camera.z))<16) ||
      (Math.abs(dx)<b.width*11*camera.z && dy<0 && dy>-b.width*18*camera.z)
   })
   if(pointer)return actions.select(pointer)
  }
  const [u,v]=iso(x,y)
  if(x<left||y<top||x>=right||y>=bottom){
   actions.select(f.buildings.find(b=>b.kind==='office'))
  }else actions.home()
 }
 canvas.onwheel=e=>{e.preventDefault();zoom(e.deltaY>0?.9:1.1,e.offsetX,e.offsetY)}
 const [plus,minus,reset]=box.querySelectorAll('button')
 plus.onclick=()=>zoom(1.2);minus.onclick=()=>zoom(1/1.2)
 reset.onclick=()=>{camera={x:0,y:0,z:Math.min(2.4,Math.max(1.15,innerWidth/300),innerHeight/320)};draw()}
 return {world,locate,bound,isDragging:()=>dragged && fingers.size>0}
}
