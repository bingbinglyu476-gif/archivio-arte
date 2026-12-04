
'use strict';
const $=q=>document.querySelector(q), main=$('#main'), dlg=$('#dialog'),modal=$('#modal');
let state=newState(),db,ready=false,busy=false,search='',filters={movement:'',priority:'',progress:'',star:false},card=null,shown=false,graded=false,feedback='',mode='',pool='due',draft,editId='',editWork='',workingArtist='',timer;
const pref=id=>state.prefs[id]||{priority:'B',progress:0,star:false};
const esc=v=>String(v??'').replace(/[<>&"']/g,c=>({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&#39;'}[c]));
function t(it,zh){return state.lang==='it'?it:state.lang==='zh'?zh:it+' · '+zh}
function label(p){return t(p.it,p.zh)}
function pairHtml(p){return state.lang==='bi'?`${esc(p.it)}<span class="translation" lang="zh">${esc(p.zh)}</span>`:esc(label(p))}
function title(p,level=1){return `<h${level}>${state.lang==='zh'?esc(p.zh):esc(p.it)}${state.lang==='bi'?`<small>${esc(p.zh)}</small>`:''}</h${level}>`}
const P=(it,zh)=>({it,zh});
const sections={artists:P('Artisti','艺术家'),works:P('Opere','作品图像库'),time:P('Cronologia','时间线'),links:P('Collegamenti','知识关联'),quiz:P('Ripasso','记忆训练'),data:P('Archivio dati','数据管理')};
const fields={name:P('Nome','姓名'),born:P('Nascita','生年'),died:P('Morte','卒年'),region:P('Area','地区'),period:P('Periodo / movimento','时期或流派'),movement:P('Movimento principale','主要流派'),keywords:P('Parole chiave','关键词'),style:P('Caratteristiche stilistiche','视觉识别特征'),timeline:P('Evoluzione stilistica','风格演变'),works:P('Opere principali','代表作品'),importance:P('Importanza storico-artistica','艺术史地位'),context:P('Contesto storico','历史背景'),links:sections.links,quick:P('Ripasso rapido','快速记忆卡'),sources:P('Fonti','资料来源'),title:P('Titolo','作品名称'),date:P('Data in catalogo','馆藏标注年代'),year:P('Anno per ordinamento','排序年份'),material:P('Supporto / materiali','载体及材料'),technique:P('Tecnica','技法'),museum:P('Collezione','收藏地点'),analysis:P('Lettura visiva','核心分析'),image:P('Immagine','图片'),source:P('Scheda del museo','馆藏及图版来源'),aliases:P('Altri titoli accettati','可接受的其他名称'),text:P('Nota','说明'),target:P('Artista collegato','关联艺术家'),work:P('Opera illustrata','配图作品'),q:P('Domanda','问题'),a:P('Risposta','答案'),label:P('Titolo della fonte','来源名称'),url:P('URL','网址')};
const prompts={artist:P('Chi ha realizzato quest’opera?','这是谁的作品？'),title:P('Come si intitola quest’opera?','这幅作品叫什么？'),period:P('A quale periodo o movimento appartiene quest’opera?','这件作品属于哪个时期或流派？'),keyword:P('Ricorda una parola chiave.','回忆一个核心关键词。'),reverse:P('A quale artista rimandano queste parole?','这些关键词指向哪位艺术家？')};
const prog=[P('Da iniziare','未开始'),P('In studio','学习中'),P('Appreso','已掌握')];
const link=(href,txt)=>`<a href="${esc(href)}" target="_blank" rel="noopener noreferrer">${esc(txt)} ↗</a>`;
const btn=(action,txt,id='',cls='')=>`<button type="button" class="${cls}" data-action="${action}" data-id="${esc(id)}">${esc(txt)}</button>`;
const option=(v,s,sel)=>`<option value="${esc(v)}"${String(v)===String(sel)?' selected':''}>${esc(s)}</option>`;
const choices=(id,items,val,aria)=>`<select id="${id}" aria-label="${esc(aria)}">${items.map(([k,s])=>option(k,s,val)).join('')}</select>`;
const para=p=>`<p class="pair">${pairHtml(p)}</p>`;
const route=()=>location.hash.slice(1).split('/');
const find=id=>state.artists.find(a=>a.id===id);
const image=(w,cls='plate',hide=false)=>w?.image?`<img class="${cls}" src="${esc(window.ARCHIVIO_MEDIA[w.image]||w.image)}" alt="${esc(hide?t('Opera da riconoscere','待识别作品'):label(w.title))}">`:`<div class="empty">${t('Nessuna immagine','暂无图片')}</div>`;
function msg(s){$('#status').textContent=s;clearTimeout(timer);timer=setTimeout(()=>$('#status').textContent='',5000)}
async function openDB(){
  return new Promise((ok,no)=>{const req=indexedDB.open('Archivio-dArte-personale',1);req.onupgradeneeded=()=>req.result.createObjectStore('archive');req.onerror=()=>no(req.error);req.onsuccess=()=>ok(req.result)});
}
async function readDB(){return new Promise((ok,no)=>{const r=db.transaction('archive').objectStore('archive').get('current');r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)})}
async function save(next){
  if(!ready||busy)throw Error(t('Archivio occupato o non scrivibile','档案忙碌或不可写入'));
  busy=true;
  try{
    validateState(next);
    await new Promise((ok,no)=>{const tx=db.transaction('archive','readwrite'),st=tx.objectStore('archive'),r=st.get('current');let conflict=false;
      r.onsuccess=()=>{if((r.result?.rev||0)!==state.rev){conflict=true;tx.abort();return}next.rev=state.rev+1;st.put(next,'current')};
      tx.oncomplete=ok;tx.onabort=()=>no(Error(conflict?t('Modifiche in altra scheda. Ricarica la pagina.','另一标签已更改数据，请刷新后重试。'):t('Salvataggio fallito. Controlla lo spazio disponibile.','保存失败，请检查可用空间。')));tx.onerror=()=>{};
    });state=next;
  }finally{busy=false}
}
function selectArtists(){const q=normalize(search);return state.artists.filter(a=>{let p=pref(a.id);return (!filters.star||p.star)&&(!filters.priority||p.priority===filters.priority)&&(!filters.progress||p.progress===Number(filters.progress))&&(!filters.movement||a.movement.it===filters.movement)&&(!q||normalize(textIndex(a)).includes(q))})}
function toolbar(){
  const entries=[...new Map(state.artists.filter(a=>a.movement.it).map(a=>[a.movement.it,label(a.movement)])).entries()];
  return `<div class="tools">${choices('movement',[['',t('Tutti i movimenti','全部流派')],...entries],filters.movement,label(fields.movement))}${choices('priority',[['',t('Priorità','优先级')],...['A','B','C'].map(v=>[v,v])],filters.priority,t('Priorità','优先级'))}${choices('progress',[['',t('Progresso','学习进度')],...prog.map((p,i)=>[i,label(p)])],filters.progress,t('Progresso','学习进度'))}${btn('stars',(filters.star?'★ ':'☆ ')+t('Preferiti','收藏'),'',filters.star?'primary':'')}${btn('reset',t('Azzera filtri','清除筛选'))}</div>`
}
const tags=a=>`<div class="tags">${a.keywords.map(k=>`<span class="tag">${esc(label(k))}</span>`).join('')}</div>`;
const head=(p,extra='')=>`<div class="heading">${title(p)}<div class="actions">${extra}</div></div>`;
const empty=()=>`<p class="empty">${t('Nessun risultato','暂无结果')}</p>`;
const pathA=a=>'#artist/'+a.id, pathW=(a,w)=>'#work/'+a.id+'/'+w.id;
function cards(list){return `<div class="grid">${list.map(a=>`<article class="card"><a class="cardlink" href="${pathA(a)}">${image(a.works.find(w=>w.image),'plate cover')}<div class="cardbody"><div class="meta">${a.born||'—'} – ${a.died||'—'}　 /　${esc(label(a.movement))}</div>${title(a.name,3)}${tags(a)}</div></a><div class="cardbody row"><span class="meta">${pref(a.id).priority}　·　${label(prog[pref(a.id).progress])}</span>${btn('star',pref(a.id).star?'★':'☆',a.id)}</div></article>`).join('')}</div>`}
const workTile=(a,w)=>`<article class="card"><a class="cardlink" href="${pathW(a,w)}">${image(w)}<div class="cardbody"><div class="meta">${esc(w.date)}　/　${esc(label(a.name))}</div>${title(w.title,3)}</div></a></article>`;
function gallery(list){return list.length?`<div class="grid">${list.map(([a,w])=>workTile(a,w)).join('')}</div>`:empty()}
const section=(p,html)=>`<section class="section">${title(p,2)}${html}</section>`;
const rows=(list,render)=>list.map(render).join('')||'—';
function events(items){return rows(items.sort((x,y)=>x.year-y.year),x=>`<div class="line"><span class="year">${x.year||'—'}</span><div><a href="${x.href}">${esc(x.name)}</a>${para(x.text)}</div></div>`)}
function connections(a){return rows(a.links,l=>`<div class="record">${para(l.text)}${find(l.target)?`<a href="#artist/${l.target}">${esc(label(find(l.target).name))} →</a>`:''}</div>`)}
function profile(a){
  const p=pref(a.id);return head(a.name,btn('editArtist',t('Modifica','编辑'),a.id)+btn('star',p.star?'★':'☆',a.id))+`<div class="facts">${[[P('Identità','身份'),(a.born||'—')+' – '+(a.died||'—')],[fields.region,label(a.region)],[fields.period,label(a.period)],[fields.movement,label(a.movement)]].map(([k,v])=>`<div><small>${esc(label(k))}</small><strong>${esc(v)}</strong></div>`).join('')}</div><div class="tools">${choices('artistPriority',['A','B','C'].map(k=>[k,t('Priorità','优先级')+' '+k]),p.priority,'ABC')}${choices('artistProgress',prog.map((v,i)=>[i,label(v)]),p.progress,t('Progresso','学习进度'))}</div>`+
    section(fields.keywords,tags(a))+section(fields.style,`<div class="twocol">${rows(a.style,s=>{let w=a.works.find(w=>w.id===s.work);return `<figure>${w?`<a href="${pathW(a,w)}">${image(w)}</a><figcaption>${esc(label(w.title))}</figcaption>`:''}${para(s.text)}</figure>`})}</div>`)+section(fields.timeline,events(a.timeline.map(x=>({...x,href:pathA(a),name:label(a.name)}))))+
    section(fields.works,`<p>${btn('addWork',t('＋ Aggiungi opera','＋ 添加作品'),a.id)}</p>`+gallery(a.works.map(w=>[a,w])))+section(fields.importance,para(a.importance))+section(fields.links,connections(a))+section(fields.context,para(a.context))+section(fields.quick,rows(a.quick,v=>`<details><summary>${esc(label(v.q))}</summary>${para(v.a)}</details>`))+section(fields.sources,rows(a.sources,s=>`<div>${s.url?link(s.url,s.label):esc(s.label)}</div>`))+btn('deleteArtist',t('Elimina artista','删除艺术家'),a.id,'danger')
}
function workPage(a,w){return `<p><a href="${pathA(a)}">← ${esc(label(a.name))}</a></p>`+head(w.title,btn('editWork',t('Modifica opera','编辑作品'),w.id))+`<figure class="frame">${image(w,'workpic')}</figure><div class="facts">${['date','period','material','technique','museum'].map(k=>`<div><small>${label(fields[k])}</small><strong>${esc(k==='date'?w[k]:label(w[k]))}</strong></div>`).join('')}</div>`+section(fields.analysis,para(w.analysis))+(w.source?link(w.source,label(fields.source)):'')+`<p>${btn('deleteWork',t('Elimina opera','删除作品'),w.id,'danger')}</p>`}
function listPage(page){
  const artists=selectArtists(),q=normalize(search),works=artists.flatMap(a=>a.works.filter(w=>!q||normalize(textIndex(w)+' '+textIndex(a.name)).includes(q)).map(w=>[a,w]));
  let h=head(sections[page],page==='artists'?btn('addArtist',t('＋ Aggiungi artista','＋ 添加艺术家'),'','primary'):'')+toolbar();
  if(page==='artists')return h+(artists.length?cards(artists):empty())+(q?section(sections.works,gallery(works)):'');
  if(page==='works')return h+gallery(works);
  if(page==='time')return h+events(artists.flatMap(a=>[...a.timeline.map(e=>({...e,name:label(a.name),href:pathA(a)})),...a.works.map(w=>({year:w.year,name:label(w.title)+' · '+w.date,href:pathW(a,w),text:w.analysis}))]));
  return h+rows(artists,a=>section(a.name,connections(a)));
}
function poolCards(){return questions(state.artists).filter(c=>(!mode||mode===c.mode)&&(pool==='all'||(pool==='wrong'?state.reviews[c.key]?.wrong:!state.reviews[c.key]||state.reviews[c.key].due<=Date.now())))}
function pick(last=''){let options=poolCards();if(options.length>1)options=options.filter(c=>c.key!==last);options.sort((a,b)=>(state.reviews[a.key]?.due||0)-(state.reviews[b.key]?.due||0)||pref(a.a.id).priority.localeCompare(pref(b.a.id).priority));let first=options[0];let similar=first?options.filter(c=>pref(c.a.id).priority===pref(first.a.id).priority&&(state.reviews[c.key]?.due||0)===(state.reviews[first.key]?.due||0)):[];card=similar[Math.floor(Math.random()*similar.length)]||null;shown=false;graded=false;feedback=''}
function quiz(){
  const all=questions(state.artists),review=Object.values(state.reviews),total=review.reduce((s,v)=>s+v.total,0),right=review.reduce((s,v)=>s+v.right,0);
  let h=head(sections.quiz)+`<div class="facts">${[[t('Da ripassare','到期及新题'),all.filter(c=>!state.reviews[c.key]||state.reviews[c.key].due<=Date.now()).length],[t('Tentativi','作答次数'),total],[t('Corrette','正确率'),total?Math.round(right/total*100)+'%':'—'],[t('Errori aperti','待纠正'),review.filter(x=>x.wrong).length]].map(([k,v])=>`<div><small>${k}</small><strong>${v}</strong></div>`).join('')}</div><div class="tools">${choices('mode',[['',t('Tutte le domande','全部题型')],...modes.map(k=>[k,label(prompts[k])])],mode,t('Tipo','题型'))}${choices('pool',[['due',t('In scadenza e nuove','到期与新题')],['wrong',t('Solo errori','只练错题')],['all',t('Pratica libera','自由练习')]],pool,t('Mazzo','题库'))}</div>`;
  if(!card)pick();if(!card)h+=`<p class="empty">${t('Nessuna carta in questa selezione.','这一组暂时没有题目。')}</p>`;
  else{const c=card,expected=c.mode==='keyword'?c.a.keywords.map(label).join(' / '):c.mode==='title'?label(c.w.title):c.mode==='period'?label(c.w.period):label(c.a.name);
  h+=`<section class="quiz">${title(prompts[c.mode],2)}${c.w?image(c.w,'plate',true):c.mode==='keyword'?title(c.a.name,3):tags(c.a)}<form id="answerForm" class="tools"><input id="answer" aria-label="${t('Risposta','答案')}" placeholder="${t('Italiano o cinese','中文或意大利语')}" ${shown?'disabled':''}><button class="primary" ${shown?'disabled':''}>${t('Verifica','核对')}</button></form>${shown?`<div class="panel"><b>${esc(feedback)}</b><p>${esc(expected)}</p>${c.w?para(c.w.analysis):''}${graded?`<small>${t('Prossimo ripasso','下次复习')} ${new Date(state.reviews[c.key].due).toLocaleString(state.lang==='zh'?'zh-CN':'it-IT')}</small>`:`${btn('correct',t('Ricordata','记得'))} ${btn('wrong',t('Da rivedere','没记住'))}`}</div>`:btn('reveal',t('Mostra risposta','翻看答案'))} ${btn('next',t('Prossima →','下一题 →'))}</section>`}
  const missed=all.filter(c=>state.reviews[c.key]?.errors);return h+section(P('Registro degli errori','错题记录'),rows(missed,c=>`<div class="record"><a href="${c.w?pathW(c.a,c.w):pathA(c.a)}">${esc(label(c.w?.title||c.a.name))}</a> · ${esc(label(prompts[c.mode]))} · ×${state.reviews[c.key].errors} · ${state.reviews[c.key].wrong?t('Da rivedere','待纠正'):t('Corretta','已纠正')}</div>`));
}
function dataPage(){return head(sections.data)+section(P('Backup personale','个人备份'),para(P('Il backup include immagini, preferiti, priorità, progresso e risultati. Il ripristino sostituisce l’intero archivio.','完整备份包含图片、收藏、优先级、进度及答题记录。恢复备份会替换当前全部数据。'))+btn('backup',t('Esporta backup','导出完整备份'),'','primary')+' '+btn('restore',t('Ripristina backup','恢复备份')))+section(P('Schede degli artisti','艺术家数据包'),para(P('Importa una o più schede. A parità di ID la scheda viene aggiornata. I nuovi ID aggiungono artisti e carte di ripasso.','可批量导入。相同 ID 更新档案，新 ID 新增艺术家，并自动生成复习卡。'))+btn('export',t('Esporta schede','导出全部档案'))+' '+btn('import',t('Importa JSON','批量导入 JSON'))+` <a class="action" download href="artist-template.json">${t('Modello JSON','下载 JSON 模板')}</a>`)+section(P('Guida','使用说明'),`<a href="guide.html" target="_blank">${t('Apri la guida','打开使用说明')} ↗</a>`)+`<input hidden type="file" id="jsonFile" accept=".json,application/json">`}
function render(){const [r='artists',id,wid]=route(),page=r||'artists',a=find(id),w=a?.works.find(v=>v.id===wid);
  document.documentElement.lang=state.lang==='zh'?'zh-CN':'it';$('#lang').value=state.lang;$('#search').placeholder=t('Cerca ovunque…','全局搜索…');$('#nav').innerHTML=Object.entries(sections).map(([k,p])=>`<a class="${(page===k||page==='artist'&&k==='artists'||page==='work'&&k==='works')?'on':''}" href="#${k}">${esc(label(p))}</a>`).join('');
  if(!dlg.open)main.innerHTML=page==='artist'&&a?profile(a):page==='work'&&w?workPage(a,w):page==='quiz'?quiz():page==='data'?dataPage():listPage(['artists','works','time','links'].includes(page)?page:'artists');
}

