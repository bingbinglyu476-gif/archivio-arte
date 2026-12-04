
'use strict';
let importType='',editType='';
function pathValue(path){return path?path.split('.').reduce((value,k)=>value[k],draft):draft}
function setValue(path,v){const keys=path.split('.'),key=keys.pop();pathValue(keys.join('.'))[key]=v}
function editorField(k,s,v,path){
  const name=fields[k]?label(fields[k]):k,mark=`data-path="${esc(path)}"`;
  if(Array.isArray(s))return `<fieldset><legend>${esc(name)}</legend>${v.map((value,i)=>`<div class="record">${editorField(k,s[0],value,path+'.'+i)}${btn('removeItem',t('− Rimuovi voce','− 移除此项'),path+'.'+i)}</div>`).join('')}${btn('append',t('＋ Aggiungi voce','＋ 新增条目'),path)}</fieldset>`;
  if(s===pair)return `<fieldset><legend>${esc(name)}</legend>${['it','zh'].map(l=>`<label class="field">${l==='it'?'Italiano':'中文'}<textarea data-path="${path}.${l}">${esc(v[l])}</textarea></label>`).join('')}</fieldset>`;
  if(typeof s==='object')return Object.entries(s).filter(([key])=>key!=='id'&&!(editType==='artist'&&key==='works')).map(([key,shape])=>editorField(key,shape,v[key],path?path+'.'+key:key)).join('');
  if(k==='target'||k==='work'){const list=k==='target'?state.artists.map(a=>[a.id,label(a.name)]):(draft.works||[]).map(w=>[w.id,label(w.title)]);return `<label class="field">${esc(name)} <select ${mark}>${[['','—'],...list].map(([id,n])=>option(id,n,v)).join('')}</select></label>`}
  if(s==='image')return `<fieldset><legend>${esc(name)}</legend>${v?image(draft,'workpic'):''}<label class="field">${t('Carica JPG, PNG, WebP o AVIF','上传 JPG、PNG、WebP 或 AVIF')}<input type="file" id="upload" accept="image/jpeg,image/png,image/webp,image/avif"></label>${v?btn('clearPic',t('Rimuovi immagine','移除图片')):''}</fieldset>`;
  return `<label class="field">${esc(name)}<input ${mark} type="${s==='year'?'number':s==='url'?'url':'text'}" value="${esc(v)}"></label>`;
}
const formShape=()=>editType==='artist'?artistShape:workShape;
function showEditor(){const scroll=dlg.scrollTop;modal.innerHTML=title(editType==='artist'?P('Scheda artista','编辑艺术家档案'):P('Scheda opera','编辑作品'),2)+`<form id="editForm">${editorField('',formShape(),draft,'')}<div class="controls actions"><button class="primary">${t('Salva','保存')}</button>${btn('close',t('Annulla','取消'))}<span id="formError" role="alert"></span></div></form>`;if(!dlg.open)dlg.showModal();dlg.scrollTop=scroll}
function startEditor(type,a,w){editType=type;workingArtist=a?.id||'';editId=type==='artist'?a?.id:w?.id;draft=copy((type==='artist'?a:w)||blank(formShape()));showEditor();dlg.scrollTop=0}
function schemaAt(path){return path.split('.').reduce((s,k)=>Array.isArray(s)?s[0]:s[k],formShape())}
function download(name,obj){const href=URL.createObjectURL(new Blob([JSON.stringify(obj,null,2)],{type:'application/json'})),a=document.createElement('a');a.href=href;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(href),30000)}
function stamp(){return new Date().toISOString().replace(/[:.]/g,'-')}
async function storeEdit(){
  const next=copy(state);
  if(editType==='artist'){const i=next.artists.findIndex(a=>a.id===editId);if(i===-1)next.artists.push(draft);else next.artists[i]=draft}
  else {const a=next.artists.find(a=>a.id===workingArtist),i=a.works.findIndex(w=>w.id===editId);if(i===-1)a.works.push(draft);else a.works[i]=draft}
  catalog(next.artists);prune(next);await save(next);card=null;dlg.close();location.hash=editType==='artist'?'artist/'+draft.id:'work/'+workingArtist+'/'+draft.id;render();msg(t('Salvato','已保存'))
}
async function score(ok,comment){if(!card||graded||busy)return;const next=copy(state);next.reviews[card.key]=record(next.reviews[card.key],ok);const p=copy(pref(card.a.id));if(!p.progress)p.progress=1;next.prefs[card.a.id]=p;await save(next);graded=true;shown=true;feedback=comment;render()}
function alertError(err){const s=err?.message||String(err);if(dlg.open&&$('#formError'))$('#formError').textContent=s;else msg(s)}
async function importFile(file){
  const obj=JSON.parse((await file.text()).replace(/^\uFEFF/,''));let next;
  if(importType==='restore'){validateState(obj);if(!confirm(t('Sostituire tutti i dati con il backup','用备份替换全部现有数据')+` (${obj.artists.length})?`))return;next=obj}
  else{if(obj.version!==1||obj.kind!=='archivio-artists')fail('version / kind');catalog(obj.artists);
    const n=obj.artists.filter(a=>find(a.id)).length;if(!confirm(t('Nuovi artisti','新增艺术家')+` ${obj.artists.length-n} · `+t('Schede da aggiornare','将替换的同 ID 档案')+` ${n}?`))return;
    next=copy(state);next.artists=mergeArtists(next.artists,obj.artists);prune(next)}
  await save(next);card=null;search='';$('#search').value='';filters={priority:'',movement:'',progress:'',star:false};render();msg(t('Importazione completata','导入完成'))
}
async function actions(action,id){
  const [,aid,wid]=route(),a=find(aid);
  if(action==='stars'){filters.star=!filters.star;render();return}
  if(action==='reset'){filters={priority:'',movement:'',progress:'',star:false};search='';$('#search').value='';render();return}
  if(action==='star'){const next=copy(state);next.prefs[id]={...pref(id),star:!pref(id).star};await save(next);render();return}
  if(action==='addArtist'||action==='editArtist'){startEditor('artist',find(id));return}
  if(action==='addWork'||action==='editWork'){startEditor('work',a,action==='editWork'?a.works.find(w=>w.id===id):null);return}
  if(action==='deleteArtist'||action==='deleteWork'){
    const delArtist=action==='deleteArtist',item=delArtist?a:a.works.find(w=>w.id===wid);
    if(!confirm(t('Eliminare la scheda e i relativi risultati','确认删除档案及其关联答题记录')+' — '+label(delArtist?item.name:item.title)+'?'))return;
    const next=copy(state);if(delArtist){next.artists=next.artists.filter(v=>v.id!==aid);next.artists.forEach(v=>v.links.forEach(l=>{if(l.target===aid)l.target=''}))}
    else{const edited=next.artists.find(v=>v.id===aid);edited.works=edited.works.filter(v=>v.id!==wid);edited.style.forEach(s=>{if(s.work===wid)s.work=''})}
    prune(next);await save(next);card=null;location.hash=delArtist?'artists':'artist/'+aid;return
  }
  if(action==='close'){dlg.close();return}
  if(action==='append'){pathValue(id).push(blank(schemaAt(id)[0]));showEditor();return}
  if(action==='removeItem'){const path=id.split('.'),index=Number(path.pop());pathValue(path.join('.')).splice(index,1);showEditor();return}
  if(action==='clearPic'){draft.image='';showEditor();return}
  if(action==='next'){pick(card?.key);render();return}
  if(action==='reveal'){shown=true;feedback=t('Risposta di riferimento','参考答案');render();return}
  if(action==='correct'||action==='wrong'){await score(action==='correct',t('Autovalutazione registrata','已记录自评'));return}
  if(action==='backup'||action==='export'){let artists=portable(state.artists);download('Archivio-'+action+'-'+stamp()+'.json',action==='backup'?{...state,artists}:{kind:'archivio-artists',version:1,artists});return}
  if(action==='restore'||action==='import'){importType=action;$('#jsonFile').value='';$('#jsonFile').click()}
}
document.addEventListener('click',e=>{const b=e.target.closest('button[data-action]');if(b)actions(b.dataset.action,b.dataset.id).catch(alertError)});
document.addEventListener('input',e=>{let el=e.target;if(el.dataset.path)setValue(el.dataset.path,el.type==='number'?Number(el.value):el.value);
  if(el.id==='search'){search=el.value;if(route()[0]!=='artists')location.hash='artists';render()}});
document.addEventListener('submit',async e=>{e.preventDefault();try{
  if(e.target.id==='editForm')await storeEdit();
  if(e.target.id==='answerForm'&&!shown){const value=$('#answer').value;if(!value.trim())return;const ok=matches(card,value);await score(ok,ok?t('Corretto','答对了'):t('Da rivedere','需要复习')+' · '+value)}
}catch(err){alertError(err)}});
document.addEventListener('change',async e=>{const el=e.target;try{
  if(el.id==='lang'){const next=copy(state);next.lang=el.value;await save(next);render()}
  else if(['movement','priority','progress'].includes(el.id)){filters[el.id]=el.value;render()}
  else if(el.id==='artistPriority'||el.id==='artistProgress'){const id=route()[1],next=copy(state);next.prefs[id]={...pref(id),...(el.id==='artistPriority'?{priority:el.value}:{progress:Number(el.value)})};await save(next);render()}
  else if(el.id==='mode'||el.id==='pool'){if(el.id==='mode')mode=el.value;else pool=el.value;pick();render()}
  else if(el.id==='jsonFile'&&el.files[0])await importFile(el.files[0]);
  else if(el.id==='upload'&&el.files[0]){
    const f=el.files[0];if(!['image/jpeg','image/webp','image/avif','image/png'].includes(f.type))fail('JPG / PNG / WebP / AVIF');
    const captured=draft,form=$('#editForm');form.inert=true;
    try{const bitmap=await createImageBitmap(f);const scale=Math.min(1,1600/Math.max(bitmap.width,bitmap.height)),canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale));const ctx=canvas.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);bitmap.close();captured.image=canvas.toDataURL('image/jpeg',.88);if(draft===captured&&dlg.open)showEditor()}finally{form.inert=false}
  }
}catch(err){alertError(err);if(!dlg.open)render()}});
window.addEventListener('hashchange',()=>{if(dlg.open)dlg.close();render();window.scrollTo(0,0)});
(async()=>{try{db=await openDB();const current=await readDB();if(current)state=validateState(current);else catalog(state.artists);ready=true;render()}catch(err){main.innerHTML=`<div class="empty">${t('Impossibile aprire i dati locali. Prova Chrome o Edge in una finestra normale.','无法打开本地数据。请使用 Chrome 或 Edge 的普通窗口。')}<p>${esc(err.message)}</p></div>`}})();

