/* Smart Course Guide. Standalone; does not change pace, clock, route or audio.
 * All positions are absolute race metres; the caller owns the simulation. */
function createCourseCueEngine(cues, {startM = 0, endM = Infinity} = {}) {
  if (!Array.isArray(cues) || !Number.isFinite(startM) || startM < 0 || !(endM > startM)) throw new TypeError('Invalid cue range');
  for (let i = 0; i < cues.length; i++) {
    const c = cues[i];
    if (!c || !Number.isFinite(c.at) || c.at < startM || c.at >= endM ||
      (i && c.at <= cues[i-1].at) || !Number.isFinite(c.landmark) || c.landmark < startM || c.landmark > endM ||
      !['landmark','pace','turn'].includes(c.kind) || typeof c.title !== 'string' || !c.title.trim() ||
      typeof c.text !== 'string' || !c.text.trim()) throw new TypeError('Invalid or unsorted cue at index '+i);
  }
  let last = startM - .01, shown = -1, pending = -1, until = 0, visible = -1;
  const priority = i => cues[i]?.kind === 'landmark' ? 0 : 1;
  function reset(m) { last=m-.01; shown=-1; pending=-1; until=0; visible=-1; }
  // nowMs is the caller's *active viewing* clock, not elapsed race time.
  function step(m, nowMs, playing, rate=1) {
    if (!Number.isFinite(m) || !Number.isFinite(nowMs) || !(rate>0)) return -1;
    if (m < last-.02) reset(m);
    if (m >= endM) { reset(m); return -1; }
    if (!playing) { if (Math.abs(m-last)>.05) reset(m); return visible; }
    // A jump may land inside a cue's local window; never replay the entire prior route.
    if (shown===-1 && pending===-1) {
      let near=-1;
      for (let i=0;i<cues.length;i++) if(cues[i].at<=m && m-cues[i].at<=Math.min(60,Math.max(20,cues[i].landmark-cues[i].at+15))) near=i;
      if (near>=0) { pending=near; shown=near; }
    }
    for (let i=shown+1;i<cues.length;i++) {
      if (cues[i].at>m) break;
      if (cues[i].at>last) { if(pending<0 || priority(i)>=priority(pending)) pending=i; shown=i; }
    }
    last=m;
    if (visible>=0 && (nowMs>=until || (rate>=10 && pending>=0 && priority(pending)>priority(visible)))) visible=-1;
    if (visible<0 && pending>=0) {
      const i=pending; pending=-1;
      if (m-cues[i].at<=250) { visible=i; until=nowMs+(rate>=20?2800:rate>=10?3800:rate>1?5200:8500); }
    }
    return visible;
  }
  return {reset,step};
}

/* Optional shared-domain preference; use only for explicitly approved HTTPS origins.
 * No identity, personal information, external network request or authorization data. */
function createCourseGuidePreference(raceId, sharedCookie, env = globalThis) {
  if (typeof raceId!=='string' || !/^[a-z0-9][a-z0-9-]{0,95}$/.test(raceId)) throw new TypeError('Invalid raceId');
  const key='rr_course_guide_v1_'+raceId;
  const domain=sharedCookie?.domain;
  const loc=env.location;
  const shared=typeof domain==='string' && /^[a-z0-9-]+(?:\.[a-z0-9-]+)+$/.test(domain) &&
    loc?.protocol==='https:' && sharedCookie?.origins?.includes(loc.origin) &&
    (loc.hostname===domain || loc.hostname.endsWith('.'+domain));
  let memory=true;
  function read() {
    if (shared) { try {
      const found=env.document.cookie.split(';').map(s=>s.trim()).find(s=>s.startsWith(key+'='));
      const v=found?.slice(key.length+1); if(v==='on'||v==='off') return memory=v==='on';
    } catch(_){} }
    try { const v=env.localStorage.getItem(key); if(v==='on'||v==='off') return memory=v==='on'; } catch(_){}
    return memory;
  }
  function save(enabled) {
    memory=!!enabled; const v=memory?'on':'off';
    try{env.localStorage.setItem(key,v);}catch(_){}
    if(shared) try{env.document.cookie=key+'='+v+'; Domain='+domain+'; Path=/; Max-Age=31536000; SameSite=Lax; Secure';}catch(_){}
  }
  return {key,read,save};
}

/* Inline this file and course-guide.css; create once after the DOM exists.
 * getControlTop(): viewport y of the highest visible bottom control row.
 * `preference` may be an adapter to the existing validated per-race preference contract. */
function createCourseGuide({cues,startM=0,endM,raceId,sharedCookie,preference,getControlTop,parent=document.body}) {
  const engine=createCourseCueEngine(cues,{startM,endM});
  const prefs=preference||createCourseGuidePreference(raceId,sharedCookie);
  if(document.getElementById('rr-guide')) throw new Error('Only one course guide per player');
  const make=(tag,id)=>{const e=document.createElement(tag);e.id=id;return e;};
  const root=make('section','rr-guide'),card=make('div','rr-guide-card'),toggle=make('button','rr-guide-toggle');
  const meta=make('span','rr-guide-meta'),title=make('strong','rr-guide-title'),body=make('p','rr-guide-text');
  root.hidden=true; root.setAttribute('aria-label','智慧賽道導覽');
  card.hidden=true; card.setAttribute('role','status');card.setAttribute('aria-live','polite');card.setAttribute('aria-atomic','true');
  toggle.type='button';toggle.setAttribute('aria-controls',card.id);
  card.append(meta,title,body); root.append(card,toggle); parent.append(root);
  let enabled=prefs.read()!==false,lastIndex=-1,needsReset=true,lastLayout=-Infinity,clock=0,prevNow=null;
  function paintToggle(){toggle.textContent=enabled?'賽道導覽 · 開':'賽道導覽 · 關';toggle.setAttribute('aria-pressed',String(enabled));}
  function clear(){needsReset=true;card.hidden=true;lastIndex=-1;}
  function change(value){if(enabled===value)return;enabled=value;clear();paintToggle();}
  function toggleGuide(){change(!enabled);prefs.save(enabled);}
  function refresh(){change(prefs.read()!==false);}
  function storage(e){if(!prefs.key||e.key===prefs.key)refresh();}
  function visibility(){if(!document.hidden)refresh();prevNow=null;}
  paintToggle();toggle.addEventListener('click',toggleGuide);window.addEventListener('focus',refresh);window.addEventListener('storage',storage);document.addEventListener('visibilitychange',visibility);
  function update({nowMs,metres,running,rate=1,blocked=false}) {
    if(prevNow!==null&&running&&!blocked&&!document.hidden)clock+=Math.min(350,Math.max(0,nowMs-prevNow));prevNow=nowMs;
    root.hidden=blocked||document.hidden||metres>=endM;
    if(root.hidden){clear();return;}
    if(nowMs-lastLayout>120){const top=getControlTop?.();if(Number.isFinite(top))root.style.bottom=Math.max(12,innerHeight-top+10)+'px';lastLayout=nowMs;}
    if(needsReset){engine.reset(metres);needsReset=false;}
    const i=engine.step(metres,clock,running&&enabled,rate);
    if(!enabled||i<0){card.hidden=true;lastIndex=-1;return;}
    if(i!==lastIndex){const c=cues[i];card.dataset.kind=c.kind;meta.textContent=({landmark:'地標導覽',pace:'配速策略',turn:'賽道提醒'})[c.kind]+' · 約 '+(c.landmark/1000).toFixed(2)+' km';title.textContent=c.title;body.textContent=c.text;lastIndex=i;}
    card.hidden=false;
  }
  return {update,reset:clear,refresh,dispose(){toggle.removeEventListener('click',toggleGuide);window.removeEventListener('focus',refresh);window.removeEventListener('storage',storage);document.removeEventListener('visibilitychange',visibility);root.remove();}};
}
