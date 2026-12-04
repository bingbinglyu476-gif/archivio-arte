'use strict';
// A single field description powers validation, default values and the record editor.
const pair = {it:'text',zh:'text'};
const workShape = {id:'id',title:pair,date:'text',year:'year',period:pair,material:pair,technique:pair,museum:pair,analysis:pair,image:'image',source:'url',aliases:['text']};
const artistShape = {id:'id',name:pair,born:'year',died:'year',region:pair,period:pair,movement:pair,keywords:[pair],style:[{work:'text',text:pair}],timeline:[{year:'year',text:pair}],works:[workShape],importance:pair,links:[{target:'text',text:pair}],context:pair,quick:[{q:pair,a:pair}],sources:[{label:'text',url:'url'}]};
const copy = value => structuredClone(value);
const uid = () => 'id-'+crypto.randomUUID();
function blank(shape){
  if(Array.isArray(shape)) return [];
  if(typeof shape==='object') return Object.fromEntries(Object.entries(shape).map(([k,v])=>[k,blank(v)]));
  return shape==='id'?uid():shape==='year'?0:'';
}
function fail(path){throw Error('Dati non validi / 数据格式有误 · '+path)}
function valid(shape,v,path){
  if(Array.isArray(shape)){if(!Array.isArray(v))fail(path);v.forEach((item,i)=>valid(shape[0],item,path+'.'+i));return}
  if(typeof shape==='object'){if(!v||typeof v!=='object'||Array.isArray(v))fail(path);for(const [k,s] of Object.entries(shape))valid(s,v[k],path+'.'+k);return}
  if(shape==='year'){if(!Number.isInteger(v)||Math.abs(v)>99999)fail(path);return}
  if(typeof v!=='string')fail(path);
  if(shape==='id'&&(!/^[a-zA-Z0-9_-]{1,100}$/.test(v)||['__proto__','constructor','prototype'].includes(v)))fail(path);
  if(shape==='url'&&v&&!/^https?:\/\/[^ \s]+$/i.test(v))fail(path);
  if(shape==='image'&&v&&!Object.hasOwn(window.ARCHIVIO_MEDIA,v)&&!/^data:image\/(?:jpeg|png|webp|avif);base64,[A-Za-z0-9+/]+=*$/i.test(v))fail(path);
}
function catalog(list){
  if(!Array.isArray(list))fail('artists');
  const ids=new Set();
  for(const a of list){
    valid(artistShape,a,'artists');if(ids.has(a.id)||!a.name.it.trim()||!a.name.zh.trim())fail(a.id+'.name/id');ids.add(a.id);
    const works=new Set();
    for(const w of a.works){if(works.has(w.id)||!w.title.it.trim()||!w.title.zh.trim())fail(w.id+'.title/id');works.add(w.id)}
    for(const s of a.style)if(s.work&&!works.has(s.work))fail('style.work · '+s.work);
  }
  return list;
}
const normalize = s => String(s).normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/^(la |le |il |lo |gli |i |l['’])/,'').replace(/[\p{P}\p{Z}\s]/gu,'');
const modes=['artist','title','period','keyword','reverse'];
function questions(artists){
  const cards=[];
  for(const a of artists){
    const names=[a.name.it,a.name.zh,a.name.it.split(' ').at(-1),a.name.zh.split(/[·・]/).at(-1)].filter(Boolean);
    const add=(mode,w,answers)=>cards.push({key:[a.id,w?.id||'',mode].join('/'),mode,a,w,answers});
    for(const w of a.works.filter(w=>w.image)){
      add('artist',w,names);add('title',w,[w.title.it,w.title.zh,...w.aliases]);
      if(w.period.it||w.period.zh)add('period',w,[w.period.it,w.period.zh]);
    }
    const keys=a.keywords.filter(k=>k.it||k.zh);
    if(keys.length){add('keyword',null,keys.flatMap(k=>[k.it,k.zh]));add('reverse',null,names)}
  }
  return cards;
}
function matches(card,answer){return answer.trim()!==''&&card.answers.filter(Boolean).some(x=>normalize(x)===normalize(answer))}
const DAY=86400000;
function record(previous,ok,now=Date.now()){
  const old=previous||{total:0,right:0,streak:0,errors:0};
  const streak=ok?old.streak+1:0;
  return {total:old.total+1,right:old.right+Number(ok),errors:old.errors+Number(!ok),streak,last:now,due:now+(ok?[1,3,7,14,30,60][Math.min(5,streak-1)]*DAY:600000),wrong:!ok};
}
function newState(){return {version:1,kind:'archivio-backup',artists:copy(window.ARCHIVIO_SEED.artists),prefs:{},reviews:{},lang:'bi',rev:0}}
function validateState(s){
  if(s?.version!==1||s.kind!=='archivio-backup')fail('version / kind');
  catalog(s.artists);
  if(!['bi','zh','it'].includes(s.lang)||!s.prefs||!s.reviews||typeof s.prefs!=='object'||typeof s.reviews!=='object'||Array.isArray(s.prefs)||Array.isArray(s.reviews))fail('preferences');
  for(const [k,p] of Object.entries(s.prefs))if(!p||!['A','B','C'].includes(p.priority)||![0,1,2].includes(p.progress)||typeof p.star!=='boolean'||!s.artists.some(a=>a.id===k))fail('prefs.'+k);
  for(const [k,r] of Object.entries(s.reviews))if(!r||!['total','right','errors','streak','due','last'].every(f=>Number.isSafeInteger(r[f])&&r[f]>=0)||r.total!==r.right+r.errors||typeof r.wrong!=='boolean')fail('reviews.'+k);
  return s;
}
function prune(s){
  const ids=new Set(s.artists.map(a=>a.id)),keys=new Set(questions(s.artists).map(c=>c.key));
  for(const key of Object.keys(s.reviews))if(!keys.has(key))delete s.reviews[key];
  for(const key of Object.keys(s.prefs))if(!ids.has(key))delete s.prefs[key];
}
function portable(list){return list.map(a=>({...a,works:a.works.map(w=>({...w,image:window.ARCHIVIO_MEDIA[w.image]||w.image}))}))}
function textIndex(v){if(v===null||v===undefined)return '';if(typeof v!=='object')return String(v);return Object.entries(v).filter(([k])=>!['image','source','url','id'].includes(k)).map(([,val])=>textIndex(val)).join(' ')}
function mergeArtists(current,incoming){catalog(incoming);const map=new Map(current.map(a=>[a.id,a]));incoming.forEach(a=>map.set(a.id,a));return [...map.values()]}

