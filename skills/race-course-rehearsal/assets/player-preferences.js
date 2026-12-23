/* Browser-local, per-race user choices. No tracking or network requests. */
function createRacePreferences(raceId) {
 const key='race-rehearsal.preferences.v1:'+raceId;
 const valid={
  quality:v=>Number.isInteger(v)&&v>=0&&v<=2,
  muted:v=>typeof v==='boolean',
  rate:v=>[1,4,12,30].includes(v),
  weather:v=>Number.isInteger(v)&&v>=0&&v<=3,
  overview:v=>typeof v==='boolean',
  pace:v=>Number.isFinite(v)&&v>=180&&v<=720
 };
 const clean=obj=>Object.fromEntries(Object.entries(valid).filter(([k,fn])=>fn(obj?.[k])).map(([k])=>[k,obj[k]]));
 let stored={}, persistent=false;
 try {stored=clean(JSON.parse(globalThis.localStorage.getItem(key)||'{}'));persistent=true} catch(_){}
 const location=globalThis.location;
 const file=location?.protocol==='file:'||location?.protocol==='blob:';
 // URL fragment is a navigation-only fallback for local files or blocked storage.
 const prefix='#rr-prefs=';
 const hash=location?.hash||'';
 let forwarded={};
 if(hash.startsWith(prefix)&&hash.length<1024){
  try {const obj=JSON.parse(decodeURIComponent(hash.slice(prefix.length)));if(obj.raceId===raceId)forwarded=clean(obj.prefs)} catch(_){}
 }
 let prefs={...stored,...forwarded};
 const write=()=>{
  try {globalThis.localStorage.setItem(key,JSON.stringify(prefs));persistent=true} catch(_){persistent=false}
 };
 const fragment=()=>prefix+encodeURIComponent(JSON.stringify({raceId,prefs}));
 const refreshFragment=()=>{
  if((file||!persistent)&&location){
   try {globalThis.history.replaceState(null,'',fragment())} catch(_){}
  }
 };
 if(Object.keys(forwarded).length){write();if(!file&&persistent){try{globalThis.history.replaceState(null,'',location.pathname+location.search)}catch(_){}}}
 return {
  read:()=>({...prefs}),
  save:patch=>{prefs={...prefs,...clean(patch)};write();refreshFragment()},
  nextUrl:url=>file||!persistent?url.split('#')[0]+fragment():url,
  persistent:()=>persistent
 };
}
