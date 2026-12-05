const DB_NAME='zorky-sound-db', DB_VERSION=1, STORE='tracks', PLAYLISTS='playlists';
const $=id=>document.getElementById(id);
const audio=$('audio');
let db, tracks=[], playlists=[], currentId=null, menuTrackId=null, filter='all', shuffle=false, repeat=false;
const openDB=()=>new Promise((resolve,reject)=>{const r=indexedDB.open(DB_NAME,DB_VERSION);r.onupgradeneeded=()=>{const d=r.result;if(!d.objectStoreNames.contains(STORE))d.createObjectStore(STORE,{keyPath:'id'});if(!d.objectStoreNames.contains(PLAYLISTS))d.createObjectStore(PLAYLISTS,{keyPath:'id'});};r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)});
const tx=(store,mode='readonly')=>db.transaction(store,mode).objectStore(store);
const all=store=>new Promise((res,rej)=>{const r=tx(store).getAll();r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)});
const put=(store,obj)=>new Promise((res,rej)=>{const r=tx(store,'readwrite').put(obj);r.onsuccess=()=>res();r.onerror=()=>rej(r.error)});
const del=(store,id)=>new Promise((res,rej)=>{const r=tx(store,'readwrite').delete(id);r.onsuccess=()=>res();r.onerror=()=>rej(r.error)});
const uid=()=>crypto.randomUUID?crypto.randomUUID():Date.now()+'-'+Math.random();
const cleanName=s=>s.replace(/\.[^.]+$/,'').replace(/[_-]+/g,' ').trim();
function toast(s){const t=$('toast');t.textContent=s;t.classList.add('show');setTimeout(()=>t.classList.remove('show'),2300)}
function durationText(n){if(!Number.isFinite(n))return'—:—';return Math.floor(n/60)+':'+String(Math.floor(n%60)).padStart(2,'0')}
function escapeHTML(s){return String(s||'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
async function refresh(){tracks=(await all(STORE)).sort((a,b)=>b.added-a.added);playlists=await all(PLAYLISTS);render()}
function render(){
 $('trackCount').textContent=tracks.length+' треков';$('emptyState').style.display=tracks.length?'none':'block';
 renderTracks($('recentList'),tracks.slice(0,8));const q=$('searchInput').value.toLowerCase();
 const shown=tracks.filter(t=>(filter!=='favorites'||t.favorite)&&[t.title,t.artist,t.album].join(' ').toLowerCase().includes(q));
 renderTracks($('libraryList'),shown);$('libraryEmpty').style.display=shown.length?'none':'block';
 $('playlistEmpty').style.display=playlists.length?'none':'block';
 $('playlistList').innerHTML=playlists.map(p=>`<button class="playlist-card" data-playlist="${p.id}"><div class="playlist-art">♫</div><b>${escapeHTML(p.name)}</b><small>${p.trackIds.length} треков</small></button>`).join('');
}
function renderTracks(el,list){el.innerHTML=list.map(t=>`<div class="track-row" data-track="${t.id}"><div class="art">♫</div><div class="track-info"><b>${escapeHTML(t.title)}</b><span>${escapeHTML(t.artist||'Неизвестный исполнитель')} · ${durationText(t.duration)}</span></div><div class="track-actions"><button data-action="play" aria-label="Воспроизвести">▶</button><button data-action="menu">•••</button></div></div>`).join('')}
function trackById(id){return tracks.find(t=>t.id===id)}
async function importFile(file){if(!file.type.startsWith('audio/')&&!/\.(mp3|m4a|aac|wav|flac|ogg|opus)$/i.test(file.name))return;const id=uid();const rec={id,title:cleanName(file.name),artist:'Локальный файл',album:'Моя музыка',mime:file.type||'audio/mpeg',blob:file,added:Date.now(),favorite:false,duration:0};await put(STORE,rec);const u=URL.createObjectURL(file);const probe=new Audio();probe.src=u;probe.onloadedmetadata=async()=>{rec.duration=probe.duration||0;await put(STORE,rec);URL.revokeObjectURL(u);await refresh()};}
async function importFiles(files){let n=0;for(const f of files){if(f.size>300*1024*1024){toast('Файл больше 300 МБ: '+f.name);continue}if(f.type.startsWith('audio/')||/\.(mp3|m4a|aac|wav|flac|ogg|opus)$/i.test(f.name)){await importFile(f);n++}}await refresh();toast(n?`Добавлено файлов: ${n}`:'Подходящие аудиофайлы не найдены')}
function showAdd(){$('addDialog').showModal()}
function showPlayer(){if(!currentId)return;$('playerDialog').showModal();updatePlayer()}
function updatePlayer(){const t=trackById(currentId);if(!t)return;$('nowTitle').textContent=t.title;$('nowArtist').textContent=t.artist||'Неизвестный исполнитель';$('miniTitle').textContent=t.title;$('miniArtist').textContent=t.artist||'Неизвестный исполнитель';$('nowFav').textContent=t.favorite?'♥':'♡';$('playBtn').textContent=audio.paused?'▶':'Ⅱ';$('miniPlay').textContent=audio.paused?'▶':'Ⅱ';$('miniPlayer').classList.remove('hidden')}
async function play(id){const t=trackById(id);if(!t)return;currentId=id;const url=URL.createObjectURL(t.blob);if(window._currentObjectURL)URL.revokeObjectURL(window._currentObjectURL);window._currentObjectURL=url;audio.src=url;try{await audio.play()}catch(e){toast('Нажми ▶, чтобы начать воспроизведение')}updatePlayer();showMini();if('mediaSession'in navigator){navigator.mediaSession.metadata=new MediaMetadata({title:t.title,artist:t.artist||'Zorky Sound',album:t.album||'Моя музыка'});navigator.mediaSession.setActionHandler('play',()=>audio.play());navigator.mediaSession.setActionHandler('pause',()=>audio.pause());navigator.mediaSession.setActionHandler('previoustrack',previous);navigator.mediaSession.setActionHandler('nexttrack',next)}}
function showMini(){ $('miniPlayer').classList.remove('hidden');}
function togglePlay(){if(!currentId){if(tracks[0])play(tracks[0].id);return}if(audio.paused)audio.play();else audio.pause();updatePlayer()}
function next(){if(!tracks.length)return;let i=tracks.findIndex(t=>t.id===currentId);let n=shuffle?Math.floor(Math.random()*tracks.length):(i+1)%tracks.length;play(tracks[n].id)}
function previous(){if(audio.currentTime>3){audio.currentTime=0;return}let i=tracks.findIndex(t=>t.id===currentId);play(tracks[(i-1+tracks.length)%tracks.length].id)}
async function toggleFavorite(id){const t=trackById(id);if(!t)return;t.favorite=!t.favorite;await put(STORE,t);render();updatePlayer()}
async function deleteTrack(id){if(!confirm('Удалить трек из библиотеки?'))return;if(currentId===id){audio.pause();audio.removeAttribute('src');currentId=null;$('miniPlayer').classList.add('hidden')}await del(STORE,id);await refresh();toast('Трек удалён')}
async function makePlaylist(){const name=prompt('Название плейлиста:');if(!name?.trim())return;const p={id:uid(),name:name.trim(),trackIds:[]};await put(PLAYLISTS,p);await refresh();toast('Плейлист создан')}
async function addToPlaylist(){if(!menuTrackId||!playlists.length){toast('Сначала создай плейлист');return}const names=playlists.map((p,i)=>`${i+1}. ${p.name}`).join('\n');const choice=prompt('В какой плейлист добавить?\n'+names);const p=playlists[Number(choice)-1];if(!p)return;p.trackIds=[...new Set([...p.trackIds,menuTrackId])];await put(PLAYLISTS,p);$('trackMenu').close();await refresh();toast('Добавлено в плейлист')}
$('addTop').onclick=showAdd;$('heroAdd').onclick=showAdd;$('emptyAdd').onclick=showAdd;$('closeAdd').onclick=()=>$('addDialog').close();$('chooseFiles').onclick=()=>$('fileInput').click();$('fileInput').onchange=e=>{importFiles([...e.target.files]);e.target.value=''};
$('importUrl').onclick=async()=>{const url=$('urlInput').value.trim();if(!url)return toast('Вставь ссылку');try{const r=await fetch(url);if(!r.ok)throw Error();const blob=await r.blob();if(!blob.type.startsWith('audio/'))throw Error();const name=decodeURIComponent(url.split('/').pop().split('?')[0])||'Импортированный трек.mp3';await importFile(new File([blob],name,{type:blob.type}));$('urlInput').value='';$('addDialog').close();toast('Файл загружается в библиотеку')}catch(e){toast('Не удалось скачать. Нужна прямая ссылка с разрешённым CORS.')}};
document.querySelectorAll('.tab').forEach(b=>b.onclick=()=>{document.querySelectorAll('.tab').forEach(x=>x.classList.toggle('active',x===b));document.querySelectorAll('.view').forEach(x=>x.classList.toggle('active',x.id===b.dataset.view))});
document.querySelectorAll('.chip').forEach(b=>b.onclick=()=>{filter=b.dataset.filter;document.querySelectorAll('.chip').forEach(x=>x.classList.toggle('selected',x===b));render()});
$('searchInput').oninput=render;$('createPlaylist').onclick=makePlaylist;
document.body.addEventListener('click',e=>{const row=e.target.closest('[data-track]');if(row){const id=row.dataset.track;if(e.target.dataset.action==='menu'){menuTrackId=id;$('trackMenu').showModal()}else play(id)}const pc=e.target.closest('[data-playlist]');if(pc){const p=playlists.find(x=>x.id===pc.dataset.playlist);const ts=p?.trackIds.map(trackById).filter(Boolean);if(ts?.length)play(ts[0].id);else toast('В плейлисте пока нет треков')}});
$('closeMenu').onclick=()=>$('trackMenu').close();$('menuFavorite').onclick=async()=>{await toggleFavorite(menuTrackId);$('trackMenu').close()};$('menuDelete').onclick=()=>deleteTrack(menuTrackId);$('menuPlaylist').onclick=addToPlaylist;
$('miniPlay').onclick=togglePlay;$('miniNext').onclick=next;$('miniPlayer').onclick=e=>{if(!e.target.closest('button'))showPlayer()};
$('closePlayer').onclick=()=>$('playerDialog').close();$('playBtn').onclick=togglePlay;$('prevBtn').onclick=previous;$('nextBtn').onclick=next;$('shuffleBtn').onclick=()=>{shuffle=!shuffle;$('shuffleBtn').style.color=shuffle?'var(--orange)':'#bbb'};$('repeatBtn').onclick=()=>{repeat=!repeat;$('repeatBtn').style.color=repeat?'var(--orange)':'#bbb'};$('nowFav').onclick=()=>toggleFavorite(currentId);
$('seekBar').oninput=e=>{if(audio.duration)audio.currentTime=(e.target.value/1000)*audio.duration};
audio.ontimeupdate=()=>{if(!audio.duration)return;$('seekBar').value=audio.currentTime/audio.duration*1000;$('currentTime').textContent=durationText(audio.currentTime);$('duration').textContent=durationText(audio.duration);$('miniProgress').style.width=(audio.currentTime/audio.duration*100)+'%'};
audio.onplay=updatePlayer;audio.onpause=updatePlayer;audio.onended=()=>{if(repeat){audio.currentTime=0;audio.play()}else next()};
$('playerMore').onclick=()=>{if(currentId){menuTrackId=currentId;$('trackMenu').showModal()}};
(async()=>{try{db=await openDB();await refresh();if('serviceWorker'in navigator&&location.protocol.startsWith('http'))navigator.serviceWorker.register('./sw.js').catch(()=>{});}catch(e){toast('Не удалось открыть локальную библиотеку')}})();
