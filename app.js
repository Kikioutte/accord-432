import {unlocked,restoreKey,unlock,forgetKey,prepare,take,cancelBuffer} from './vault.js';
import {online} from './catalogue.js';
import {addTrack, askDurability, estimateStorage, listTracks, readBlob, removeTrack} from './storage.js';
import {isMP3, localTitle, readPack, safeHTTPS, sha256} from './files.js';

const $ = id => document.getElementById(id);
const SVG = 'http://www.w3.org/2000/svg';
const posKey='accord432-ecoute-v1';
const collator=new Intl.Collator('fr',{sensitivity:'base',numeric:true});
const audio=$('audio');
const ui={
 tracks:new Map(), queue:[], view:'bibliotheque', filter:'all',
 active:null, generation:0, url:null, pendingSeek:0,
 restore:0, lastSaved:0, scrubbing:false, busy:false, notice:null, importController:null
};
const rain = [
  {
    "id": "rain-33",
    "title": "Pluie pour la nuit",
    "artist": "Learn Powerful Meditation Techniques",
    "duration": 28793,
    "stream": "https://content.rss.com/episodes/397534/3055164/meditation-life-skills-podcast/2026_08_08_11_53_12_635febd3-0189-424a-bede-604c76242fb1.mp3",
    "source": "https://podcasts.apple.com/us/podcast/8-hours-rain-sounds-for-sleep-study-432hz-miracle-tone/id1578918377?i=1000781067992&uo=4"
  },
  {
    "id": "rain-11",
    "title": "Musique binaurale et pluie",
    "artist": "Deep Sleep Sounds",
    "duration": 7342,
    "stream": "https://pscrb.fm/rss/p/afp-130748-injected.calisto.simplecastaudio.com/15e47cba-87b2-4c97-8959-e5314b51d494/episodes/1b4b408c-3488-4239-b74d-cd36b170f475/audio/128/default.mp3?aid=rss_feed&awCollectionId=15e47cba-87b2-4c97-8959-e5314b51d494&awEpisodeId=1b4b408c-3488-4239-b74d-cd36b170f475&feed=iEtFYQyO",
    "source": "https://podcasts.apple.com/us/podcast/432hz-binaural-healing-sleep-music-with-rain-sounds/id1512016028?i=1000630351010&uo=4"
  }
];
function track(id){return ui.tracks.get(id) || rain.find(t=>t.id===id) || online.find(t=>t.id===id);}
function node(tag,text,cls){
 const n=document.createElement(tag); if(text!==undefined)n.textContent=text; if(cls)n.className=cls; return n;
}
function icon(name){
 const s=document.createElementNS(SVG,'svg'),u=document.createElementNS(SVG,'use');
 s.setAttribute('aria-hidden','true');u.setAttribute('href','#i-'+name);s.append(u);return s;
}
function button(label,action,cls='pill ghost'){
 const b=node('button',label,cls);b.type='button';b.addEventListener('click',action);return b;
}
function setIcon(button,name,label){button.setAttribute('aria-label',label);button.replaceChildren(icon(name));}
function link(text,url){
 const href=safeHTTPS(url); if(!href)return node('span',text);
 const a=node('a',text);a.href=href;a.target='_blank';a.rel='noopener noreferrer';return a;
}
function word(n,a,b=a+'s'){return n===1?a:b;}
function count(n){return n+' '+word(n,'morceau','morceaux');}
function fmt(t){
 if(!Number.isFinite(t)||t<0)return '0:00';
 const n=Math.floor(t), sec=String(n%60).padStart(2,'0');
 return n>=3600?`${Math.floor(n/3600)}:${String(Math.floor(n/60)%60).padStart(2,'0')}:${sec}`:`${Math.floor(n/60)}:${sec}`;
}
function fmtBytes(b){
 if(!Number.isFinite(b)||b<0)return 'espace inconnu';
 const gb=b/1024**3, mb=b/1024**2;
 const v=new Intl.NumberFormat('fr',{maximumFractionDigits:gb>=1?1:0});
 return gb>=1?v.format(gb)+' Go':v.format(mb)+' Mo';
}
function normalize(x){return (x||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();}
function notice(text, ms=4300){
 clearTimeout(ui.notice); const area=$('notice');
 area.textContent=text; area.hidden=false;
 ui.notice=setTimeout(()=>{area.hidden=true;},ms);
}
function getPosition(){
 try{
  const c=JSON.parse(localStorage.getItem(posKey)||'{}');
  return c && typeof c==='object'?{id:typeof c.id==='string'?c.id:null, position:Number.isFinite(c.position)?Math.max(0,c.position):0, queue:Array.isArray(c.queue)?c.queue.filter(x=>typeof x==='string'):[]}:null;
 }catch{return null;}
}
function savePosition(){
 try{
  const actual=Number.isFinite(audio.currentTime)&&audio.readyState>0?audio.currentTime:ui.pendingSeek;
  localStorage.setItem(posKey,JSON.stringify({id:ui.active,position:actual||0,queue:ui.queue}));
 }catch{/* lecture possible sans la mémorisation */}
}
function removePosition(){
 try{localStorage.removeItem(posKey);}catch{/* facultatif */}
}
function setView(which,focus=false){
 ui.view=which==='lecture'?'lecture':'bibliotheque';
 $('bibliotheque').hidden=ui.view!=='bibliotheque'; $('lecture').hidden=ui.view!=='lecture';
 for(const id of ['bibliotheque','lecture']){
  const tab=$('tab-'+id);
  if(id===ui.view)tab.setAttribute('aria-current','page');else tab.removeAttribute('aria-current');
 }
 renderPlayer();
 if(focus){
  window.scrollTo(0,0);
  (ui.view==='lecture'?$('titre-lecteur'):$('titre-biblio')).focus({preventScroll:true});
 }
}
function go(which,focus=true){
 const hash='#'+which;
 if(location.hash!==hash)history.replaceState(null,'',hash);
 setView(which,focus);
}
function library(){
 return [...ui.tracks.values()].sort((a,b)=>{
  if(a.collection && b.collection) return a.order-b.order || collator.compare(a.title,b.title);
  if(a.collection!==b.collection) return a.collection?-1:1;
  return collator.compare(a.artist,b.artist)||collator.compare(a.title,b.title);
 });
}
function visible(){
 const q=normalize($('search').value.trim());
 return library().filter(t=>(ui.filter==='all'||(ui.filter==='collection'?t.collection:!t.collection))
   &&(!q||normalize(t.title+' '+t.artist+' '+t.album).includes(q)));
}
function renderTrack(t,inQueue=false){
 const el=node('li',undefined,'track');
 if(ui.active===t.id)el.classList.add('current');
 const main=node('button',undefined,'track-main');
 main.type='button';main.dataset.track=t.id;main.dataset.action=inQueue?'queue':'play';
 main.setAttribute('aria-label','Écouter '+t.title+' par '+t.artist);
 const mark=node('span',undefined,'track-art');mark.setAttribute('aria-hidden','true');mark.append(icon(ui.active===t.id&&!audio.paused?'pause':'music'));
 const meta=node('span',undefined,'track-info');
 meta.append(node('strong',t.title),node('small',t.artist+(t.localId?' · Collection':t.stream?' · En ligne':t.collection?' · Collection 432':' · MP3 personnel')));
 main.append(mark,meta);
 main.addEventListener('click',()=>{ if(!inQueue) ui.queue=t.stream?[t.id]:visible().map(x=>x.id); start(t.id,{show:true}); });
 const dur=node('span',t.duration?fmt(t.duration):'','track-dur');dur.setAttribute('aria-hidden','true');
 const more=node('button',undefined,'icon');
 more.type='button';more.dataset.track=t.id;more.dataset.action='more';
 more.setAttribute('aria-label','Informations et options : '+t.title);
 more.append(icon('more'));more.addEventListener('click',()=>trackDetails(t.id));
 el.append(main,dur,more);return el;
}
function drawList(target,items,isQueue=false){
 const active=document.activeElement, key=active?.dataset?.track, action=active?.dataset?.action;
 const restoreFocus=key&&target.contains(active);
 const batch=document.createDocumentFragment();
 for(const x of items)batch.append(renderTrack(x,isQueue));
 target.replaceChildren(batch);
 if(restoreFocus){
   const same=[...target.querySelectorAll('button[data-track]')].find(x=>x.dataset.track===key&&x.dataset.action===action);
   if(same)same.focus({preventScroll:true});
 }
}
function renderLibrary(){
 drawList($('rain-list'),rain);
 const rows=visible(), total=ui.tracks.size;
 $('track-count').textContent=rows.length===total?count(total):`${rows.length} / ${total}`;
 $('list-hint').textContent=total?'Sur cet appareil, prêts à écouter hors connexion.':'Choisis le ZIP de ta collection ou plusieurs fichiers MP3.';
 for(const b of document.querySelectorAll('.filters [data-filter]')) b.setAttribute('aria-pressed',String(b.dataset.filter===ui.filter));
 drawList($('track-list'),rows);
 $('empty').hidden=!!rows.length;
 $('empty-title').textContent=total?'Aucun morceau ici':'Une seule fois pour les 49 titres';
 $('empty-text').textContent=total?'Essaie un autre filtre ou efface ta recherche.':'Touche « Importer ma collection » et choisis le fichier Accord 432 dans Fichiers.';
 const main=$('hero-play');
 if(total||ui.active){
  main.replaceChildren(icon('play'),node('span',ui.active?'Reprendre':'Écouter'));
  main.setAttribute('aria-label',ui.active?'Reprendre la lecture':'Écouter la collection');
 }else{
  main.replaceChildren(icon('folder'),node('span','Importer ma collection'));
  main.setAttribute('aria-label','Importer ma collection');
 }
}
function nextItems(){
 const idx=ui.queue.indexOf(ui.active);
 return (idx<0?[]:ui.queue.slice(idx+1)).map(x=>track(x)).filter(Boolean);
}
function renderPlayer(){
 const t=track(ui.active), has=Boolean(t), playing=has&&!audio.paused;
 $('playing-title').textContent=t?.title||'Choisis un morceau';
 $('playing-artist').textContent=t?.artist||'Bibliothèque et fichiers locaux';
 $('playing-origin').textContent=t?(t.localId?(localAudio(t)?'Collection • Sur cet appareil':'Collection • En ligne'):t.stream?'Pluie 432 Hz • En ligne':t.collection?'Collection 432 • Hors ligne':'MP3 personnel • Hors ligne'):'Prêt à écouter';
 $('player-details').hidden=!has;
 $('play').disabled=!has;
 setIcon($('play'),playing?'pause':'play',playing?'Pause':'Écouter');
 setIcon($('mini-play'),playing?'pause':'play',playing?'Pause':'Écouter');
 $('mini').hidden=ui.view==='lecture'||!has;
 $('mini-title').textContent=t?.title||'';
 $('mini-artist').textContent=t?.artist||'';
 $('prev').disabled=!has;
 $('next').disabled=!has||!nextItems().length;
 if(ui.view==='lecture'){
   const queue=nextItems();
   $('queue-empty').hidden=!!queue.length;
   $('queue-empty').textContent=has?'Tu écoutes le dernier morceau de cette file.':'Les prochains morceaux s’afficheront ici.';
   $('queue-count').textContent=queue.length?count(queue.length):'';
   drawList($('queue-list'),queue,true);
 }
 refreshTime();
}
function refreshTime(){
 const t=track(ui.active);
 const duration=Number.isFinite(audio.duration)&&audio.duration>0?audio.duration:t?.duration||0;
 const time=audio.readyState>0&&Number.isFinite(audio.currentTime)?audio.currentTime:ui.pendingSeek||0;
 const range=$('seek');
 range.disabled=!t||audio.readyState===0||!(duration>0);
 range.max=String(duration||1);
 if(!ui.scrubbing){
  range.value=String(Math.min(duration||0,time));
  range.setAttribute('aria-valuetext',`${fmt(time)} sur ${fmt(duration)}`);
  $('elapsed').textContent=fmt(time);
 }
 $('duration').textContent=fmt(duration);
}
function setupSession(t){
 if(!('mediaSession' in navigator))return;
 try {
  navigator.mediaSession.metadata=t&&'MediaMetadata'in window?new MediaMetadata({title:t.title,artist:t.artist,album:t.album,artwork:[{src:new URL('static/icon-512.png',location.href).href,sizes:'512x512',type:'image/png'}]}):null;
 }catch{/* non bloquant */}
}
function sessionState(){
 if(!('mediaSession'in navigator))return;
 try {
  navigator.mediaSession.playbackState=ui.active?(audio.paused?'paused':'playing'):'none';
  if(audio.duration>0&&Number.isFinite(audio.duration)&&Number.isFinite(audio.currentTime)){
   navigator.mediaSession.setPositionState?.({duration:audio.duration,position:Math.min(audio.currentTime,audio.duration),playbackRate:1});
  }
 }catch{/* Certains Safari exposent ces actions partiellement. */}
}
function clearAudio(){
 audio.pause();
 audio.removeAttribute('src');audio.load();
 if(ui.url?.startsWith("blob:"))URL.revokeObjectURL(ui.url);
 ui.url=null;
}
function playNow(){
 if(!ui.active||!ui.url)return;
 try {
  const gen=ui.generation;
  const p=audio.play();
  p?.catch((err)=>{
   if(gen!==ui.generation||err?.name==='AbortError')return;
   const msg=err?.name==='NotAllowedError'?'Touche Lecture pour démarrer.':'Impossible de lire ce morceau.';
   $('play-note').textContent=msg; notice(msg);
  });
 }catch{notice('Impossible de démarrer la lecture.');}
}
async function start(id,{autoplay=true,show=true,at=0}={}){
 const t=track(id);if(!t)return;
 if(show)go('lecture');
 if(ui.active===id&&ui.url&&!audio.error){ if(autoplay){playNow();bufferNext();}return; }
 const gen=++ui.generation;
 clearAudio(); ui.active=id;ui.pendingSeek=Number.isFinite(at)?Math.max(0,at):0;
 if(!ui.queue.includes(id))ui.queue=library().map(x=>x.id);
 $('play-note').textContent='Ouverture du morceau…';
 setupSession(t);renderPlayer();renderLibrary();savePosition();
 try{
  const encrypted=t.localId && !localAudio(t) && unlocked();
  if(encrypted&&!autoplay){$('play-note').textContent='Touche Lecture pour reprendre.';return;}
  if(!encrypted)cancelBuffer();
  if(!encrypted && t.stream && !localAudio(t)){
   // No third-party request until a deliberate play action.
   if(!autoplay){$('play-note').textContent='Touche Lecture pour reprendre en ligne.';return;}
   ui.url=t.stream;
   audio.preload='none';
   audio.src=ui.url;
   audio.playbackRate=1;
   playNow();
   return;
  }
  audio.preload='metadata';
  const blob=encrypted?await take(id):sessionFiles.get(t.localId)||await readBlob(t.localId||id);
  if(gen!==ui.generation)return;
  if(!(blob instanceof Blob) || !blob.size)throw new Error('Données locales introuvables.');
  ui.url=URL.createObjectURL(blob);
  audio.src=ui.url; audio.playbackRate=1;
  $('play-note').textContent=autoplay?'':'Prêt à reprendre.';
  if(autoplay)playNow();else audio.load();
 }catch{
  if(gen!==ui.generation)return;
  if(t.localId&&unlocked()&&!localAudio(t)){
   $('play-note').textContent='Chargement interrompu. Vérifie ta connexion et touche Lecture.';
   return;
  }
  $('play-note').textContent='Le fichier n’est plus disponible. Réimporte-le depuis Fichiers.';
  notice('Réimporte ce morceau depuis Fichiers.');
 }
}
function toggle(){
 if(!ui.active)return;
 if(!ui.url){ start(ui.active,{show:false,at:ui.pendingSeek});return; }
 if(audio.error&&track(ui.active)?.stream)start(ui.active,{show:false,at:ui.pendingSeek});
 else if(audio.paused)playNow();else audio.pause();
}
function move(direction){
 const idx=ui.queue.indexOf(ui.active);
 if(direction<0&&audio.currentTime>3){ seeking(0);return; }
 let to=idx+direction;
 while(to>=0&&to<ui.queue.length){
   const candidate=ui.queue[to];if(track(candidate)){start(candidate,{show:false});return;}to+=direction;
 }
 if(direction<0)seeking(0);
}
function seeking(sec){
 if(!Number.isFinite(sec)||!Number.isFinite(audio.duration)||audio.readyState===0)return;
 try { audio.currentTime=Math.max(0,Math.min(sec,audio.duration));savePosition();sessionState(); } catch{/* chargement ponctuel */}
}
audio.addEventListener('loadedmetadata',()=>{
 if(!ui.active||!ui.url)return;
 if(ui.pendingSeek && ui.pendingSeek<audio.duration-.35){ try{audio.currentTime=ui.pendingSeek;}catch{/* certaines pistes acceptent le seek après canplay */} }
 ui.pendingSeek=0;
 refreshTime();savePosition();sessionState();
});
audio.addEventListener('timeupdate',()=>{
 refreshTime();
 if(Date.now()-ui.lastSaved>2400){ ui.lastSaved=Date.now();savePosition();sessionState(); }
});
function bufferNext(){
 const next=nextItems()[0];
 if(unlocked()&&next?.localId&&!localAudio(next))prepare(next.id);
 else cancelBuffer();
}
audio.addEventListener('playing',()=>{bufferNext();$('play-note').textContent='';renderPlayer();renderLibrary();sessionState();});
audio.addEventListener('pause',()=>{renderPlayer();renderLibrary();savePosition();sessionState();});
audio.addEventListener('ended',()=>{
 if(nextItems().length)move(1);
 else { try{audio.currentTime=0;}catch{/* pas nécessaire */}renderPlayer();savePosition();sessionState(); }
});
audio.addEventListener('error',()=>{
 if(ui.url&&track(ui.active)?.stream){
  const msg='Flux indisponible. Vérifie ta connexion puis touche Lecture pour réessayer.';
  $('play-note').textContent=msg;notice(msg);return;
 }
 if(ui.active&&ui.url){$('play-note').textContent='Le lecteur n’a pas pu lire ce fichier.';notice('Cette piste n’a pas pu être lue.');}
});
audio.addEventListener('ratechange',()=>{if(audio.playbackRate!==1)audio.playbackRate=1;});
window.addEventListener('pagehide',savePosition);
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden')savePosition();});
if('mediaSession'in navigator){
 const handlers={play:playNow,pause:()=>audio.pause(),previoustrack:()=>move(-1),nexttrack:()=>move(1),
  seekto:e=>seeking(e.seekTime),seekbackward:e=>seeking(audio.currentTime-(e.seekOffset||10)),seekforward:e=>seeking(audio.currentTime+(e.seekOffset||10)),stop:()=>{audio.pause();seeking(0);}};
 for(const [k,f] of Object.entries(handlers)){try{navigator.mediaSession.setActionHandler(k,f);}catch{/* action non reconnue */}}
}

const dialog=$('dialog');
let dialogFocus=null;
function modal(title,children,actions){
 if(!dialog.open){dialogFocus=document.activeElement;dialog.showModal();}
 $('dialog-title').textContent=title;
 $('dialog-body').replaceChildren(...children);
 $('dialog-actions').replaceChildren(...actions);
}
function closeDialog(){
 if(ui.busy){ui.importController?.abort();return;}
 if(dialog.open)dialog.close();
}
dialog.querySelector('.dialog-close').addEventListener('click',closeDialog);
dialog.addEventListener('cancel',e=>{ e.preventDefault(); closeDialog(); });
dialog.addEventListener('close',()=>{if(dialogFocus?.isConnected)dialogFocus.focus({preventScroll:true});dialogFocus=null;});
function trackDetails(id){
 if(ui.busy)return;
 const t=track(id);if(!t)return;
 if(t.id.startsWith('online-')){onlineInfo(t);return;}
 if(t.stream){
  modal(t.title,[node('p',t.artist),node('p','Lecture en ligne sans enregistrement dans la bibliothèque. Le navigateur peut conserver des données temporaires. Le podcast peut contenir de la publicité.'),link('Voir l’épisode',t.source)],[button('Fermer',closeDialog)]);
  return;
 }
 const wrongTone=t.collection?'Accordage annoncé par la source.':'Fichier personnel. L’app ne mesure ni ne change son accordage.';
 const lines=[node('p',t.artist+(t.album?' · '+t.album:'')),node('p','Sur cet appareil · '+fmtBytes(t.size)+(t.duration?' · '+fmt(t.duration):'')),
  node('p',t.proof||wrongTone)];
 if(t.license)lines.push(node('p',t.license));
 if(t.source)lines.push(link('Source du morceau',t.source));
 if(t.licenseURL){const p=node('p');p.append(link('Voir les droits',t.licenseURL));lines.push(p);}
 modal(t.title,lines,[button('Fermer',closeDialog),button('Retirer de cet appareil',()=>confirmRemove(id),'pill danger')]);
}
function confirmRemove(id){
 const t=track(id);if(!t)return;
 modal('Retirer ce morceau ?',[
  node('p','« '+t.title+' » sera supprimé de la bibliothèque de cette application. Ton ZIP et tes fichiers originaux ne sont pas modifiés.')
 ],[button('Annuler',()=>trackDetails(id)),button('Retirer',()=>deleteTrack(id),'pill danger')]);
}
async function deleteTrack(id){
 const action=$('dialog-actions').lastElementChild;if(action)action.disabled=true;
 try{
  await removeTrack(id);
  if(ui.active===id||track(ui.active)?.localId===id){ ++ui.generation;ui.active=null;ui.pendingSeek=0;clearAudio();removePosition();setupSession(null);sessionState();$('play-note').textContent='Choisis un autre morceau.'; }
  ui.tracks.delete(id);ui.queue=ui.queue.filter(x=>x!==id&&(!track(x)?.localId||available(track(x))));
  closeDialog();renderLibrary();renderPlayer();showOnline();updateStorage();notice('Morceau retiré. Le fichier original est intact.');
 }catch{if(action)action.disabled=false;notice('Le morceau n’a pas pu être retiré.');}
}
function showCredits(){
 const credits=library().filter(x=>x.collection);
 if(!credits.length){modal('Crédits',[
  node('p','Les informations et les licences s’affichent après l’import de la collection.')
 ],[button('Fermer',closeDialog)]);return;}
 const list=node('ul',undefined,'dialog-list');
 for(const t of credits){
  const li=node('li');li.append(document.createTextNode(t.title+' · '+t.artist+' — '));
  li.append(t.source?link('source',t.source):node('span','source du créateur'));
  if(t.licenseURL){li.append(document.createTextNode(' · '),link(t.license||'Droits',t.licenseURL));}
  else if(t.license)li.append(document.createTextNode(' · '+t.license));
  list.append(li);
 }
 modal('Crédits de ma collection',[node('p','Fichiers d’origine. Les titres à usage privé doivent rester sur cet appareil.'),list],[button('Fermer',closeDialog)]);
}
async function updateStorage(){
 const total=[...ui.tracks.values()].reduce((s,t)=>s+t.size,0);
 const estimate=await estimateStorage();
 $('storage-text').textContent=`${count(ui.tracks.size)} · ${fmtBytes(total)} dans le lecteur.`+(estimate?' Espace estimé disponible pour l’app : '+fmtBytes(estimate.available)+'.':' L’espace disponible n’a pas pu être estimé.');
}
function chooseFiles(){if(!ui.busy){$('files').value='';$('files').click();}}
function probeDuration(blob){
 return new Promise(resolve=>{
  const a=document.createElement('audio'),url=URL.createObjectURL(blob);let done=false;
  const finish=value=>{if(done)return;done=true;clearTimeout(timer);a.removeAttribute('src');a.load();URL.revokeObjectURL(url);resolve(value);};
  const timer=setTimeout(()=>finish(0),4500);
  a.preload='metadata';a.onloadedmetadata=()=>finish(Number.isFinite(a.duration)?a.duration:0);a.onerror=()=>finish(0);a.src=url;
 });
}
function quotaError(err){return err?.name==='QuotaExceededError'||/quota|disk|space/i.test(err?.message||'');}
async function handleImport(files){
 if(ui.busy||!files.length)return;
 ui.busy=true;const controller=new AbortController();ui.importController=controller;
 const summary=node('p','Préparation des fichiers…');summary.setAttribute('role','status');
 const bar=document.createElement('progress');bar.setAttribute('aria-label','Avancement de l’import');
 const hint=node('p','Les fichiers sont lus un par un et restent sur cet appareil. Tu peux reprendre en sélectionnant le même pack.');
 const quit=button('Interrompre',()=>{controller.abort();quit.disabled=true;summary.textContent='Arrêt après la piste en cours…';});
 modal('Importer ma musique',[summary,bar,hint],[quit]);
 const pending=[];
 let added=0,dupes=0,invalid=0,complete=0,halt='';const errors=[];
 function checkSignal(){if(controller.signal.aborted)throw new DOMException('Import interrompu','AbortError');}
 function error(name,msg){invalid++;errors.push(name+' : '+msg);}
 try{
  for(const file of files){
   checkSignal();
   if(/\.zip$/i.test(file.name)||file.type==='application/zip'||file.type==='application/x-zip-compressed'){
    try{
     const pack=await readPack(file);
     pack.tracks.forEach((t,index)=>pending.push({src:()=>pack.blobFor(t),known:t,order:index,label:t.title,size:t.size}));
    }catch(e){error(file.name,e.message||'ZIP illisible.');}
   }else pending.push({src:()=>file.slice(0,file.size,'audio/mpeg'),filename:file.name,label:file.name,size:file.size});
  }
  bar.max=Math.max(1,pending.length);bar.value=0;
  const estimate=await estimateStorage();
  const needed=pending.reduce((sum,t)=>sum+(!t.known||!ui.tracks.has(t.known.sha)?t.size:0),0);
  if(estimate&&estimate.available<needed){
   hint.textContent='Il reste environ '+fmtBytes(estimate.available)+' pour '+fmtBytes(needed)+' à importer. Le lecteur gardera les morceaux ajoutés si le stockage est plein.';
  }
  for(const entry of pending){
   checkSignal();summary.textContent=(complete+1)+' / '+pending.length+' · '+entry.label;
   try{
    if(entry.known&&ui.tracks.has(entry.known.sha)){dupes++;continue;}
    const b=await entry.src();
    summary.textContent=(complete+1)+' / '+pending.length+' · Vérification de '+entry.label;
    if(!(await isMP3(b))){error(entry.label,'fichier MP3 non reconnu');continue;}
    const sha=await sha256(b,controller.signal);
    checkSignal();
    if(entry.known&&sha!==entry.known.sha){error(entry.label,'le fichier est incomplet ou modifié');continue;}
    if(ui.tracks.has(sha)){dupes++;continue;}
    const t=entry.known?{
      ...entry.known, path:undefined, sha:undefined, order:entry.order, collection:true
    }:{...localTitle(entry.filename),album:'',duration:await probeDuration(b),order:0,collection:false};
    checkSignal();
    if(!entry.known&&!t.duration){error(entry.label,'le navigateur ne peut pas lire sa durée');continue;}
    const meta={...t,id:sha,size:b.size,addedAt:Date.now()};
    summary.textContent=(complete+1)+' / '+pending.length+' · Copie locale de '+entry.label;
    await addTrack(meta,b,controller.signal);
    ui.tracks.set(sha,meta);added++;
   }catch(e){
    if(e?.name==='AbortError')throw e;
    if(quotaError(e)){halt='Plus assez d’espace sur cet appareil. Les morceaux déjà ajoutés restent disponibles.';break;}
    if(!e||/objectstore|indexeddb|transaction|stockage local|ancien onglet/i.test(e.message||'')){halt='Le stockage local ne répond pas. Les morceaux déjà ajoutés sont conservés si Safari l’a permis.';break;}
    error(entry.label,e.message||'fichier illisible');
   }finally{complete++;bar.value=complete;}
  }
 }catch(e){halt=e?.name==='AbortError'?'Import interrompu. Tu peux reprendre avec le même fichier.':'L’import a été interrompu : '+(e.message||'erreur locale');}
 finally{
  ui.importController=null;ui.busy=false;
  ui.filter='all';$('search').value='';
  renderLibrary();renderPlayer();showOnline();updateStorage();
  const results=[node('p',`${count(added)} ${word(added,'ajouté')} · ${dupes} ${word(dupes,'doublon ignoré','doublons ignorés')}`)];
  if(halt)results.push(node('p',halt));
  if(invalid){results.push(node('p',`${invalid} ${word(invalid,'fichier non importé','fichiers non importés')} :`));const list=node('ul',undefined,'dialog-list');for(const e of errors)list.append(node('li',e));results.push(list);}
  modal('Import terminé',results,[button('Voir ma bibliothèque',()=>{closeDialog();go('bibliotheque');},'pill primary')]);
 }
}

$('files').addEventListener('change',()=>{const files=[...$('files').files];handleImport(files);});
for(const id of ['import-top','hero-import'])$(id).addEventListener('click',chooseFiles);
$('hero-play').addEventListener('click',()=>{
 if(!ui.tracks.size&&!ui.active){chooseFiles();return;}
 if(ui.active&&track(ui.active)){go('lecture');if(audio.paused)toggle();return;}
 const all=library();ui.queue=all.map(t=>t.id);start(all[0].id);
});
for(const id of ['play','mini-play'])$(id).addEventListener('click',toggle);
$('mini-open').addEventListener('click',()=>go('lecture'));
$('player-details').addEventListener('click',()=>{if(ui.active)trackDetails(ui.active);});
$('prev').addEventListener('click',()=>move(-1));$('next').addEventListener('click',()=>move(1));
$('back-btn').addEventListener('click',()=>go('bibliotheque'));
$('tab-bibliotheque').addEventListener('click',e=>{e.preventDefault();go('bibliotheque');});
$('tab-lecture').addEventListener('click',e=>{e.preventDefault();go('lecture');});
document.querySelector('.wordmark').addEventListener('click',e=>{e.preventDefault();go('bibliotheque');});
window.addEventListener('hashchange',()=>setView(location.hash.slice(1)));
$('search').addEventListener('input',renderLibrary);
for(const b of document.querySelectorAll('.filters [data-filter]'))b.addEventListener('click',()=>{ui.filter=b.dataset.filter;renderLibrary();});
$('seek').addEventListener('input',()=>{
 ui.scrubbing=true;const val=Number($('seek').value);$('elapsed').textContent=fmt(val);
 $('seek').setAttribute('aria-valuetext',fmt(val)+' sur '+fmt(audio.duration));
});
$('seek').addEventListener('change',()=>{ui.scrubbing=false;seeking(Number($('seek').value));refreshTime();});
$('seek').addEventListener('blur',()=>{ui.scrubbing=false;refreshTime();});
$('credits').addEventListener('click',showCredits);
$('install-guide').addEventListener('click',()=>modal('Sur ton iPhone',[
 node('p','1. Ouvre l’adresse de l’application dans Safari.'),
 node('p','2. Touche Partager, puis « Sur l’écran d’accueil ». Active « Ouvrir comme app web » si l’option apparaît.'),
 node('p','3. Lance Accord 432 depuis son icône. Fais l’import dans cette app, pas dans un onglet Safari différent.'),
 node('p','4. Une fois la collection importée, teste une première lecture avec le mode avion.')
],[button('Compris',closeDialog,'pill primary')]));
$('persist').addEventListener('click',async()=>{
 const b=$('persist');b.disabled=true;const result=await askDurability();b.disabled=false;
 if(result==='granted')notice('Safari a accepté le stockage durable.');
 else notice('Safari ne garantit pas la conservation. Garde aussi le ZIP ou tes MP3 dans Fichiers.');
});
async function setUpOffline(){
 const status=$('offline-state');
 if(!('serviceWorker'in navigator)||!window.isSecureContext){status.textContent='Hors ligne non disponible ici. Une adresse HTTPS est nécessaire sur iPhone.';return;}
 try{
  await navigator.serviceWorker.register('./sw.js');
  const ready=()=>{status.textContent='L’application est prête hors connexion. Les morceaux importés restent sur cet appareil.';};
  let timeout;
  try {
   await Promise.race([navigator.serviceWorker.ready,new Promise((_,reject)=>{
    timeout=setTimeout(()=>reject(new Error('Préparation hors délai')),9500);
   })]);ready();
  } finally {clearTimeout(timeout);}
 }catch{status.textContent='La préparation hors ligne a échoué. Vérifie l’adresse du lecteur et rouvre-le.';}
}
async function init(){
 setView(location.hash.slice(1));
 try{
  await restoreKey();
  for(const t of await listTracks())ui.tracks.set(t.id,t);
  const pos=getPosition();
  if(pos?.id&&track(pos.id)&&(!track(pos.id).localId||available(track(pos.id)))){
   ui.queue=[...new Set(pos.queue)].filter(x=>track(x)&&(!track(x).localId||available(track(x))));
   if(!ui.queue.includes(pos.id))ui.queue=[pos.id];
   await start(pos.id,{autoplay:false,show:false,at:pos.position});
  }
 }catch{notice('Impossible d’ouvrir le stockage local. Essaie dans Safari hors navigation privée.',7000);}
 renderLibrary();renderPlayer();showOnline();updateStorage();setUpOffline();
}
let onlineMode='all';
let sessionFiles=new Map();
function localAudio(t){return ui.tracks.has(t.localId)||sessionFiles.has(t.localId);}
function openSession(){
 $('session-file').value='';
 $('session-file').click();
}
$('open-session').addEventListener('click',openSession);
$('session-file').addEventListener('change',async()=>{
 const file=$('session-file').files[0];
 if(!file)return;
 try{
  const pack=await readPack(file);
  const known=new Map(pack.tracks.map(t=>[t.sha,t]));
  if(!online.every(t=>known.has(t.localId)))throw Error();
  const files=new Map();
  for(const t of online)files.set(t.localId,await pack.blobFor(known.get(t.localId)));
  sessionFiles=files;
  showOnline();
  notice('Les 49 titres sont prêts pour cette session.');
 }catch{notice('Choisis le ZIP original de la collection Accord 432.',6000);}
});
function onlineInfo(t){
 const parts=[node('p',t.artist)];
 parts.push(node('p',t.strong?'Accordage compatible avec un la proche de 432 Hz.':'Accordage à 432 Hz non confirmé.'),
  node('p','Pic à 432 Hz dans '+t.tone+' des '+t.windows+' tranches complètes de 10 secondes. Une musique accordée à 432 Hz peut ne jamais jouer cette note.'),
  node('p','Dans '+t.blocks+' tranches sur '+t.windows+', les notes dominantes sont proches de la grille du la à 432 Hz.'),
  node('p','Mesures sur le MP3 de référence. La version diffusée peut varier.'),
  link('Ouvrir la page de l’artiste',t.source));
 modal(t.title,parts,[button('Fermer',closeDialog)]);
}
function available(t){return unlocked()||localAudio(t)||Boolean(t.stream);}
function askKey(){
 const file=node('input');file.type='file';file.accept='.json,application/json';
 const pw=node('input');pw.type='password';pw.autocomplete='off';pw.placeholder='Mot de passe';
 pw.setAttribute('aria-label','Mot de passe du fichier de clé');
 const status=node('p','Sélectionne Accord-432-cle-privee.json et saisis ton mot de passe. La clé reste sur cet appareil.');
 status.setAttribute('role','status');
 const submit=button('Activer',async()=>{
  if(!file.files[0]||!pw.value){status.textContent='Choisis le fichier de clé et saisis ton mot de passe.';return;}
  submit.disabled=true;
  try{
   const stored=await unlock(file.files[0],pw.value);
   pw.value='';file.value='';closeDialog();showOnline();
   notice(stored?'Collection activée sur cet appareil.':'Clé active uniquement pour cette session.');
  }catch{status.textContent='Vérifie le fichier et le mot de passe.';}
  finally{submit.disabled=false;}
 },'pill primary');
 pw.addEventListener('keydown',e=>{if(e.key==='Enter')submit.click();});
 file.setAttribute('aria-label','Fichier de clé privé');
 modal('Collection privée',[status,file,pw],[submit,button('Annuler',closeDialog)]);
 dialog.addEventListener('close',()=>{pw.value='';file.value='';},{once:true});
}
$('unlock').onclick=askKey;
$('forget').onclick=async()=>{
 if(track(ui.active)?.localId){++ui.generation;clearAudio();ui.active=null;ui.queue=[];removePosition();setupSession(null);}
 try{await forgetKey();notice('Clé oubliée. Le fichier d’origine est intact.');}
 catch{notice('Impossible de confirmer la suppression de la clé enregistrée.');}
 showOnline();renderPlayer();renderLibrary();
};
function showOnline(){
 const q=normalize($('online-search').value.trim());
 const matches={
  strong:t=>t.strong,other:t=>!t.strong,tone:t=>t.tone===t.windows,all:()=>true
 };
 const rows=online.filter(t=>matches[onlineMode](t)&&normalize(t.title+' '+t.artist).includes(q));
 for(const b of $('online-filters').querySelectorAll('button')){
  b.setAttribute('aria-pressed',String(b.dataset.mode===onlineMode));
 }
 const hints={
  strong:'Les notes mesurées sont cohérentes avec un la proche de 432 Hz.',
  other:'La mesure ne suffit pas pour confirmer le 432 Hz.',
  tone:'Pic détecté dans chaque tranche complète de 10 secondes. Son intensité peut varier.',
  all:'Touche les trois points pour voir les mesures.'
 };
 $('online-count').textContent=count(rows.length)+' · '+hints[onlineMode];
 const playable=rows.filter(available);
 $('unlock').hidden=unlocked();
 $('forget').hidden=!unlocked();
 $('vault-status').textContent=unlocked()?'Collection déverrouillée. Le lecteur prépare le titre suivant en mémoire.':'Pour écouter sans importer, ouvre ta clé privée une fois dans cette app.';
 $('session-pack').hidden=unlocked()||online.every(localAudio);
 $('session-note').textContent=online.filter(available).length+' titres disponibles. Pour les 49, ouvre le ZIP à chaque session ou importe-le une fois. Le ZIP reste dans Fichiers.';
 function listen(t){
  if(!available(t)){askKey();return;}
  ui.queue=playable.map(x=>x.id);
  start(t.id);
 }
 const play=$('online-play');
 play.disabled=!playable.length;
 play.textContent='Écouter à la suite · '+playable.length;
 play.onclick=()=>listen(playable[0]);
 $('online-list').replaceChildren(...rows.map(t=>{
  const li=node('li',undefined,'track');
  const main=button('',()=>listen(t),'track-main');
  const mark=node('span',undefined,'track-art');mark.append(icon('play'));
  const info=node('span',undefined,'track-info');
  const provider=localAudio(t)?'Sur cet appareil':available(t)?'En ligne':'Clé requise';
  info.append(node('strong',t.title),node('small',provider+' · '+t.artist));
  main.append(mark,info);
  const more=button('',()=>onlineInfo(t),'icon');
  setIcon(more,'more','Mesures et source de '+t.title);
  li.append(main,node('span',fmt(t.duration),'track-dur'),more);
  return li;
 }));
}
for(const b of $('online-filters').querySelectorAll('button')){
 b.addEventListener('click',()=>{onlineMode=b.dataset.mode;showOnline();});
}
$('online-search').addEventListener('input',showOnline);
showOnline();

init();
