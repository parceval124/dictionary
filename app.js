const $=id=>document.getElementById(id);
const FILES=['index.txt','_.json',...'abcdefghijklmnopqrstuvwxyz'].map(f=>'data/'+(f.length>1?f:f+'.json'));
const CACHE='words-v1';
let keys=[],shown=[],freq=[],shards={},shownCount=0,current=[];
const store={get(k,d){try{return JSON.parse(localStorage.getItem(k))??d}catch{return d}},set(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch{}}};
let view=store.get('view','all');
function el(tag,text,cls){const n=document.createElement(tag);if(text!=null)n.textContent=text;if(cls)n.className=cls;return n}

async function getFile(path){
  if('caches'in window){const hit=await caches.match(path).catch(()=>null);if(hit)return hit}
  const r=await fetch(path);if(!r.ok)throw new Error(path);return r;
}
const shard=L=>shards[L]??=getFile(`data/${L}.json`).then(r=>r.json()).catch(e=>{delete shards[L];throw e});

// Search
const lower=p=>{let a=0,b=keys.length;while(a<b){const m=a+b>>1;keys[m]<p?a=m+1:b=m}return a};
const has=w=>keys[lower(w)]===w;
const IRR={};('mice mouse|geese goose|teeth tooth|feet foot|children child|people person|oxen ox|lice louse|ran run|went go|gone go|was be|were be|been be|am be|is be|are be|had have|has have|did do|done do|said say|made make|took take|taken take|came come|saw see|seen see|knew know|known know|got get|gotten get|gave give|given give|found find|thought think|told tell|became become|left leave|felt feel|brought bring|began begin|begun begin|kept keep|held hold|wrote write|written write|stood stand|heard hear|meant mean|met meet|paid pay|sat sit|spoke speak|spoken speak|led lead|grew grow|grown grow|lost lose|fell fall|fallen fall|sent send|built build|understood understand|drew draw|drawn draw|broke break|broken break|spent spend|rose rise|risen rise|drove drive|driven drive|bought buy|wore wear|worn wear|chose choose|chosen choose|ate eat|eaten eat|slept sleep|swam swim|swum swim|sang sing|sung sing|drank drink|drunk drink|threw throw|thrown throw|flew fly|flown fly|caught catch|taught teach|fought fight|sought seek|sold sell|won win|hid hide|hidden hide|forgot forget|forgotten forget|froze freeze|frozen freeze|stole steal|stolen steal|tore tear|torn tear|woke wake|shook shake|shaken shake|rode ride|ridden ride|rang ring|rung ring|sank sink|sunk sink|struck strike|swore swear|sworn swear|swept sweep|wept weep|bent bend|bound bind|bled bleed|bred breed|dealt deal|dug dig|fed feed|fled flee|hung hang|knelt kneel|laid lay|lay lie|lit light|shone shine|shot shoot|slid slide|spun spin|stuck stick|stung sting|swung swing|better good|best good|worse bad|worst bad|further far|farther far').split('|').forEach(p=>{const[a,b]=p.split(' ');IRR[a]=b});
function bases(w){
  const c=IRR[w]?[IRR[w]]:[];const r=(re,...to)=>{if(re.test(w))for(const t of to)c.push(w.replace(re,t))};
  r(/ies$/,'y');r(/ves$/,'f','fe');r(/men$/,'man');r(/es$/,'','e');r(/s$/,'');r(/ied$/,'y');r(/(.)\1ed$/,'$1');r(/ed$/,'e','');r(/(.)\1ing$/,'$1');r(/ing$/,'e','');r(/ier$/,'y');r(/iest$/,'y');r(/(.)\1er$/,'$1');r(/(.)\1est$/,'$1');r(/er$/,'e','');r(/est$/,'e','');
  return[...new Set(c)].filter(x=>x.length>1&&x!==w&&has(x)).slice(0,IRR[w]?1:2);
}
function dist(a,b,max){
  let pp=[],p=Array.from({length:b.length+1},(_,i)=>i);
  for(let i=1;i<=a.length;i++){const c=[i];let lo=i;for(let j=1;j<=b.length;j++){let v=Math.min(p[j]+1,c[j-1]+1,p[j-1]+(a[i-1]===b[j-1]?0:1));if(i>1&&j>1&&a[i-1]===b[j-2]&&a[i-2]===b[j-1])v=Math.min(v,pp[j-2]+1);c[j]=v;if(v<lo)lo=v}if(lo>max)return max+1;pp=p;p=c}
  return p[b.length];
}
function guesses(q){
  const max=q.length<5?1:2,o=[];
  for(let i=0;i<keys.length;i++){const k=keys[i];if(Math.abs(k.length-q.length)>max)continue;const d=dist(q,k,max);if(d<=max)o.push([d*3+(k[0]===q[0]?0:2)-freq[i]*.4,i])}
  return o.sort((a,b)=>a[0]-b[0]).slice(0,8).map(x=>x[1]);
}
function row(k,label){const b=el('button',label,'word');b.type='button';b.onclick=()=>open(k);return b}
function recentList(box){
  const rec=store.get('recent',[]);
  if(!rec.length){box.append(el('p','Type a word to see its meaning and synonyms.','note'));return}
  const h=el('div',null,'recent-head'),c=el('button','Clear all');c.type='button';h.append(el('h2','Recent'),c);box.append(h);
  c.onclick=()=>{store.set('recent',[]);search()};
  rec.forEach(([k,d])=>{
    const r=el('div',null,'recent'),x=el('button',null,'remove');x.type='button';x.setAttribute('aria-label',`Remove ${d} from recent`);
    x.innerHTML='<svg aria-hidden="true" width="14" height="14" viewBox="0 0 14 14" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M2 2l10 10M12 2L2 12"/></svg>';
    x.onclick=()=>{
      store.set('recent',store.get('recent',[]).filter(e=>e[0]!==k));
      const next=r.nextElementSibling||r.previousElementSibling;r.remove();
      if(store.get('recent',[]).length)next.querySelector('.remove')?.focus({preventScroll:true});else search();
    };
    r.append(row(k,d),x);box.append(r);
  });
}
function more(){const f=document.createDocumentFragment();for(const i of current.slice(shownCount,shownCount+80))f.append(row(keys[i],shown[i]||keys[i]));shownCount+=80;$('results').append(f)}
function search(){
  const box=$('results'),q=$('q').value.trim().toLowerCase().replace(/[’‘]/g,"'").replace(/\s+/g,' ');
  $('clear').hidden=!$('q').value;box.replaceChildren();box.scrollTop=0;current=[];shownCount=0;
  if(!keys.length)return;
  if(!q){recentList(box);return}
  if(!has(q)){const b=bases(q);if(b.length){b.forEach(k=>box.append(row(k,k)))}}
  const a=lower(q);for(let i=a;i<keys.length&&keys[i].startsWith(q);i++)current.push(i);
  if(!current.length&&!box.children.length){current=guesses(q);box.append(el('p',current.length?'No exact match. Did you mean:':'No entries found. Check the spelling or try a shorter word.','note'))}
  more();
}
$('results').addEventListener('scroll',e=>{const t=e.target;if(shownCount<current.length&&t.scrollTop+t.clientHeight>t.scrollHeight-600)more()},{passive:true});
$('q').addEventListener('input',search);
$('q').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();const b=$('q').value.trim()&&$('results').querySelector('.word');if(b)b.click()}});
$('clear').onclick=()=>{$('q').value='';search();$('q').focus()};

// Entry
let trail=[];
function open(k){$('q').blur();history.replaceState({trail,y:$('body').scrollTop},'');trail=[...trail,k];history.pushState({trail,y:0},'');show(0)}
$('back').onclick=()=>history.back();
addEventListener('popstate',e=>{trail=e.state?.trail||[];show(e.state?.y||0)});
let entry=null,token=0;
async function show(y){
  const k=trail.at(-1),t=++token;$('list').hidden=!!k;$('entry').hidden=!k;
  if(!k){if(!$('q').value)search();return}
  $('back').lastElementChild.textContent=trail.length>1?trail.at(-2):'All words';
  $('body').replaceChildren();
  try{const s=await shard(/^[a-z]/.test(k)?k[0]:'_');if(t!==token)return;entry=s[k];
    store.set('recent',[[k,entry[0]],...store.get('recent',[]).filter(r=>r[0]!==k)].slice(0,30));draw();$('body').scrollTop=y}
  catch{if(t===token)$('body').replaceChildren(el('p','This word hasn’t been saved to your phone yet. Connect to the internet and open it again.'))}
}
function words(title,list){const f=document.createDocumentFragment();f.append(el('h3',title));const d=el('div',null,'words');for(const w of list){const k=w.toLowerCase();if(has(k)){const b=el('button',w);b.type='button';b.onclick=()=>open(k);d.append(b)}}f.append(d);return f}
function draw(){
  document.querySelectorAll('#tabs button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.v===view));
  if(!entry)return;const b=$('body'),[name,ipa,parts]=entry;b.replaceChildren(el('h1',name));if(ipa)b.append(el('p',`| ${ipa} |`,'ipa'));
  if(view!=='thesaurus')for(const[pos,senses]of parts){b.append(el('h2',pos));senses.forEach(([def,ex],i)=>{const r=el('div',null,'sense');r.append(el('b',senses.length>1?i+1:'•'));const s=el('span',def+(ex.length?': ':'.'));if(ex.length)s.append(el('em',ex.join(' | ')));r.append(s);b.append(r)})}
  if(view!=='dictionary'){
    if(view==='all')b.append(el('h2','Thesaurus','big'));let any=false;
    for(const[pos,senses]of parts){const g=senses.filter(s=>s[2].length||s[3].length||s[4].length);if(!g.length)continue;any=true;b.append(el('h2',pos));
      for(const[def,,sim,ant,br]of g){const d=el('div',null,'group');const p=el('p');p.append(el('em',def));d.append(p);if(sim.length)d.append(words('Similar',sim));if(br.length)d.append(words('Broader',br));if(ant.length)d.append(words('Opposite',ant));b.append(d)}}
    if(!any)b.append(el('p','No synonyms listed for this word.'));
  }
}
$('tabs').onclick=e=>{const v=e.target.dataset.v;if(v){view=v;store.set('view',v);draw();$('body').scrollTop=0}};

// Offline
const standalone=navigator.standalone||matchMedia('(display-mode: standalone)').matches;
async function saveOffline(){
  const s=$('status');if(!('serviceWorker'in navigator)||!('caches'in window)){s.textContent='This browser can’t save the dictionary for offline use.';return}
  try{
    await navigator.serviceWorker.register('sw.js');await navigator.serviceWorker.ready;navigator.storage?.persist?.();
    const c=await caches.open(CACHE);let n=0;const missing=[];
    for(const f of FILES)(await c.match(f))?n++:missing.push(f);
    const was=missing.length;
    for(const f of missing){s.textContent=`Saving for offline use: ${Math.round(n/FILES.length*100)}%`;const r=await fetch(f);if(!r.ok)throw 0;await c.put(f,r);n++}
    if(!standalone&&/iPhone|iPad/.test(navigator.userAgent))s.textContent='To install, tap Share, then Add to Home Screen.';
    else if(was){s.textContent='Saved. The dictionary now works without internet.';setTimeout(()=>s.textContent='',6000)}else s.textContent='';
  }catch{s.textContent='Not fully saved for offline use yet. Connect to the internet and reopen the app.'}
}
addEventListener('online',saveOffline);
history.replaceState({trail:[],y:0},'');draw();
getFile('data/index.txt').then(r=>r.text()).then(t=>{for(const l of t.split('\n')){const[k,d,f]=l.split('|');keys.push(k);shown.push(d);freq.push(+f)}search()})
  .catch(()=>$('results').replaceChildren(el('p','The word list didn’t load. Connect to the internet and reopen the app.','note'))).finally(saveOffline);
