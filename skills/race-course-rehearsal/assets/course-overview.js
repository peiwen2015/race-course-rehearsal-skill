/* North-up full-course line with current section and distance marker.
 * points: [distance in metres, projected east, projected north]; ascending chainage. */
function createCourseOverview(points,start,end,total,canvas,readout){
 const west=Math.min(...points.map(v=>v[1])),east=Math.max(...points.map(v=>v[1]));
 const south=Math.min(...points.map(v=>v[2])),north=Math.max(...points.map(v=>v[2]));
 function position(distance){
  let m=Math.max(0,Math.min(total,distance)),lo=0,hi=points.length-1;
  while(hi-lo>1){let mid=(hi+lo)>>1;if(points[mid][0]<=m)lo=mid;else hi=mid}
  const a=points[lo],b=points[hi],t=(m-a[0])/(b[0]-a[0]);
  return [m,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t]
 }
 const active=[position(start),...points.filter(p=>p[0]>start&&p[0]<end),position(end)];
 let last='';
 return function draw(distance){
  const m=Math.max(0,Math.min(total,distance)),w=canvas.clientWidth,h=canvas.clientHeight;
  const km=(m/1000).toFixed(2);
  if(readout.textContent!==km+' / '+(total/1000)+' km')readout.textContent=km+' / '+(total/1000)+' km';
  if(!w||!h)return;
  const dpr=Math.min(2,globalThis.devicePixelRatio||1),signature=[Math.round(m/2),w,h,dpr].join('/');
  if(last===signature)return;last=signature;
  canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);
  const c=canvas.getContext('2d');if(!c)return;c.setTransform(dpr,0,0,dpr,0,0);
  const padding=8,scale=Math.min(Math.max(1,w-2*padding)/(east-west),Math.max(1,h-2*padding)/(north-south));
  const project=p=>[w/2+(p[1]-(west+east)/2)*scale,h/2-(p[2]-(south+north)/2)*scale];
  const line=(values,color,width)=>{
   c.beginPath();c.moveTo(...project(values[0]));for(const p of values.slice(1))c.lineTo(...project(p));
   c.strokeStyle=color;c.lineWidth=width;c.lineJoin=c.lineCap='round';c.stroke()
  };
  line(points,'#8696a9',1.6);line(active,'#ff9667',2.8);
  const [sx,sy]=project(points[0]),[fx,fy]=project(points.at(-1));
  c.fillStyle='#71dbc5';c.beginPath();c.arc(sx,sy,2.5,0,Math.PI*2);c.fill();
  c.fillStyle='#f5f7fa';c.fillRect(fx-2,fy-2,4,4);
  const [x,y]=project(position(m));
  c.fillStyle='#ff603c';c.strokeStyle='#fff';c.lineWidth=1.8;c.beginPath();c.arc(x,y,4.5,0,Math.PI*2);c.fill();c.stroke()
 }
}
