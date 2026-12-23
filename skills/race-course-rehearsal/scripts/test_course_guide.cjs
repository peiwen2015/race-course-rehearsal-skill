/* No packages or live sites required. Synthetic fixtures; no actual race data. */
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const src=fs.readFileSync(path.join(__dirname,'../assets/course-guide.js'),'utf8');
const {createCourseCueEngine:make,createCourseGuidePreference:pref}=vm.runInNewContext(src+'\n({createCourseCueEngine,createCourseGuidePreference})');
const startM=12000,endM=14000,range={startM,endM};
const offsets=[0,140,250,360,470,630,790,1150,1260,1450,1600,1800,1940];
const strategy=new Map([[0,'pace'],[470,'turn'],[790,'pace'],[1150,'turn'],[1600,'turn'],[1800,'pace']]);
const cues=offsets.map((m,i)=>({at:startM+m,landmark:Math.min(endM,startM+m+30),kind:strategy.get(m)||'landmark',title:'Synthetic cue '+i,text:'Synthetic route reminder.'}));
const engine=()=>make(cues,range);
let e=engine();e.reset(startM-16);assert.equal(e.step(startM-1,0,true,1),-1);assert.equal(e.step(startM,100,true,1),0);assert.equal(e.step(startM,100,false,1),0);assert.equal(e.step(startM+40,9000,true,1),-1);
for(let i=0;i<cues.length;i++){e=engine();const p=cues[i].at;e.reset(p-2);assert.equal(e.step(p+0.1,100,true,1),i);}
e=engine();e.reset(startM+1170);assert.equal(e.step(startM+1170,0,false,1),-1);assert.equal(e.step(startM+1171,100,true,1),7);e.reset(startM+360);assert.equal(e.step(startM+360,500,true,1),3);assert.equal(e.step(endM,600,true,30),-1);
e=engine();e.reset(startM+1000);assert.equal(e.step(startM+1001,100,true,1),-1,'jump must not show stale events');
for(const bad of [[cues[1],cues[0]],[cues[0],cues[0]],[{...cues[0],at:startM-1}],[{...cues[0],at:endM}],[{...cues[0],kind:'unknown'}]]) assert.throws(()=>make(bad,range),{name:'TypeError'});
for(const pace of [300,390,540])for(const rate of [1,4,10,20,30]){e=engine();e.reset(startM-16);let seen=new Set();for(let t=0;t<((endM-startM+16)*pace)/rate;t+=50){const i=e.step(startM-16+t/pace*rate,t,true,rate);if(i>=0)seen.add(i);}assert.ok(seen.has(0));if(rate<=4)assert.equal(seen.size,cues.length);for(let i=0;i<cues.length;i++)if(cues[i].kind!=='landmark')assert.ok(seen.has(i),`missing strategy ${pace}/${rate}/${i}`);}
// Two independent browser origins sharing one simulated functional Cookie jar.
const jar=new Map();function environment(host,protocol='https:'){let store=new Map();const doc={get cookie(){return [...jar].map(([k,v])=>`${k}=${v}`).join('; ')},set cookie(s){const [k,v]=s.split(';')[0].split('=');jar.set(k,v);doc.lastWrite=s;}};return {document:doc,location:{hostname:host,protocol,origin:protocol+'//'+host},localStorage:{getItem:k=>store.get(k)||null,setItem:(k,v)=>store.set(k,v)}};}
const conf={domain:'example.test',origins:['https://a.example.test','https://b.example.test']};
const a=environment('a.example.test'),b=environment('b.example.test'),outside=environment('c.example.test');const pa=pref('test-race',conf,a),pb=pref('test-race',conf,b),pc=pref('test-race',conf,outside);assert.equal(pa.read(),true);pa.save(false);assert.match(a.document.lastWrite,/Domain=example\.test; Path=\/; Max-Age=31536000; SameSite=Lax; Secure/);assert.equal(pb.read(),false);pb.save(true);assert.equal(pa.read(),true);pc.save(false);assert.equal(outside.document.lastWrite,undefined);assert.equal(pa.read(),true);assert.equal(pref('other-race',conf,b).read(),true);
const blocked={location:{protocol:'file:'},get localStorage(){throw new Error('blocked')}};const pn=pref('offline-race',null,blocked);pn.save(false);assert.equal(pn.read(),false);
console.log('PASS: absolute metres, validation, cue crossing, seek/rewind, pause, finish, 15 pace/rate scenarios, cookie origin/race separation, blocked storage');
