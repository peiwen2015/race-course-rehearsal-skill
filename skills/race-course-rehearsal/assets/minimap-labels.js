// rr-minimap-labels-v2: absolute kilometre labels with bounded, collision-aware placement.
function rrMiniMarkers(startM,endM,pointCount){
 const ms=[startM];for(let m=(Math.floor(startM/1000)+1)*1000;m<endM;m+=1000)ms.push(m);
 if(endM>startM)ms.push(endM);
 return ms.map(m=>({m,index:Math.round((m-startM)/Math.max(1,endM-startM)*(pointCount-1)),label:(m/1000)+'K'}))
}
function rrDrawMiniLabels(c,w,h,course,startM,endM,weight){
 if(w<72||h<42||course.length<2)return;
 const markers=rrMiniMarkers(startM,endM,course.length),font=Math.max(9,Math.min(12,w/14)),bh=font+6,edge=4;
 const clamp=(n,a,b)=>Math.min(Math.max(n,a),Math.max(a,b));
 const overlap=(a,b)=>Math.max(0,Math.min(a.x+a.w,b.x+b.w)-Math.max(a.x,b.x))*Math.max(0,Math.min(a.y+a.h,b.y+b.h)-Math.max(a.y,b.y));
 const reserved=[{x:w-23,y:0,w:23,h:28},{x:w-38,y:h-20,w:38,h:20}],placed=[];
 c.save();c.font='bold '+font+'px sans-serif';c.textAlign='center';c.textBaseline='middle';
 for(const {index,label} of markers){
  const [x,y]=course[index],bw=Math.ceil(c.measureText(label).width)+8,gap=Math.max(8,weight+7);
  const offsets=[[gap, -bh/2],[-gap-bw,-bh/2],[-bw/2,-gap-bh],[-bw/2,gap],[gap,-gap-bh],[-gap-bw,-gap-bh],[gap,gap],[-gap-bw,gap]];
  const candidates=offsets.map(([dx,dy])=>{
   const r={x:clamp(x+dx,edge,w-bw-edge),y:clamp(y+dy,edge,h-bh-edge),w:bw,h:bh};
   let score=placed.reduce((v,p)=>v+overlap(r,p)*120,0)+reserved.reduce((v,p)=>v+overlap(r,p)*35,0);
   // Prefer clear map space over the course line and kilometre/runner dots.
   for(let i=0;i<course.length;i+=4){const [px,py]=course[i];if(px>=r.x-3&&px<=r.x+bw+3&&py>=r.y-3&&py<=r.y+bh+3)score+=5}
   for(const q of markers){const [px,py]=course[q.index];if(px>=r.x-6&&px<=r.x+bw+6&&py>=r.y-6&&py<=r.y+bh+6)score+=80}
   score+=Math.hypot(x-r.x-bw/2,y-r.y-bh/2)*.15;
   return {r,score}
  }).sort((a,b)=>a.score-b.score);
  const r=candidates[0].r;placed.push(r);
  c.beginPath();c.moveTo(x,y);c.lineTo(clamp(x,r.x,r.x+bw),clamp(y,r.y,r.y+bh));c.lineWidth=1;c.strokeStyle='#d7e6f09c';c.stroke();
  c.fillStyle='#0a1726ed';c.fillRect(r.x,r.y,bw,bh);
  c.fillStyle='#f4f8ff';c.fillText(label,r.x+bw/2,r.y+bh/2+.4);
 }
 c.restore()
}
