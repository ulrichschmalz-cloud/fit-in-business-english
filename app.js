/* Fit in... Business English – interaktive Übungen
   Autor: Ulrich Schmalz · läuft ohne Server (GitHub Pages) */
(function(){
"use strict";
const D = window.FIBE;
const $ = (s,el=document)=>el.querySelector(s);
const app = $("#app");
const LVRATE = {A1:0.8, A2:0.88, B1:0.95, B2:1.0, C1:1.0};
const LVCOL = {A1:"#2E9E5B",A2:"#13A3A3",B1:"#1F6FD1",B2:"#6A3FC1",C1:"#B3123A","A1/A2":"#F2A900","B1/B2":"#F2A900"};

/* ---------- Speicher (robust) ---------- */
const store = {
  get(k,d){ try{ const v=localStorage.getItem("fibe:"+k); return v?JSON.parse(v):d; }catch(e){ return d; } },
  set(k,v){ try{ localStorage.setItem("fibe:"+k, JSON.stringify(v)); }catch(e){} }
};
let prog = store.get("prog",{});           // { "5": {vocab:1, dialog:1, ...} }
let xp = store.get("xp",0);
let settings = store.get("settings",{rate:1, accent:"auto", sr:"auto"}); if(settings.pitch==null) settings.pitch=1.1; settings.vmap=settings.vmap||{};

function md(s){ return String(s).replace(/&/g,"&amp;").replace(/</g,"&lt;")
  .replace(/\*\*(.+?)\*\*/g,"<strong>$1</strong>").replace(/\*(.+?)\*/g,"<em>$1</em>").replace(/\n/g,"<br>"); }
function esc(s){ return String(s).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/"/g,"&quot;"); }
function norm(s){ return String(s).toLowerCase().replace(/[’‘`´]/g,"'").replace(/[^a-z0-9'%€$£.\s-]/g," ").replace(/\s+/g," ").trim().replace(/\.$/,""); }
function shuffle(a,seed){ a=a.slice(); let s=seed||Math.floor(Math.random()*1e6);
  for(let i=a.length-1;i>0;i--){ s=(s*9301+49297)%233280; const j=Math.floor(s/233280*(i+1)); [a[i],a[j]]=[a[j],a[i]]; } return a; }
function toast(t){ const el=$("#toast"); el.textContent=t; el.classList.add("on"); clearTimeout(el._t); el._t=setTimeout(()=>el.classList.remove("on"),2200); }
function addXP(n,msg){ xp+=n; store.set("xp",xp); $("#xp").textContent="⭐ "+xp+" XP"; if(msg) toast(msg+"  +"+n+" XP"); }
function mark(n,part){ prog[n]=prog[n]||{}; if(!prog[n][part]){ prog[n][part]=1; store.set("prog",prog); addXP(10, "Geschafft! 🎉"); } }
const PARTS=["vocab","dialog","grammar","order","speak","culture"];
function pct(n){ const p=prog[n]||{}; return Math.round(PARTS.filter(k=>p[k]).length/PARTS.length*100); }

/* ---------- Stimmen (Text-to-Speech) ---------- */
const SPK=()=>D.speakers,CFG=()=>settings,RATEOF=l=>LVRATE[l]||1;
/* ---------- Stimmen-Engine v2: Geschlecht vor Akzent, jede Figur eine eigene Stimme, hellere Stimmen ---------- */
let voices=[], VMAP={};
const FEMN=["sonia","libby","maisie","hollie","bella","abbi","elsie","olivia","jenny","aria","ava","emma","michelle","nancy","sara","amber","ashley","cora","elizabeth","jane","natasha","annette","carly","freya","joanne","kim","tina","clara","emily","neerja","ezinne","luna","leah","molly","imani","yan","hazel","susan","zira","heera","catherine","linda","samantha","karen","moira","tessa","veena","serena","kate","fiona","martha","stephanie","allison","victoria","nicky","isha","shelley","sandy","flo","grandma","kathy","agnes","vicki","zoe","jessa","aisha","asilia","rosa","zuri","mia","holly","lily","grace","ellie","anna","rebecca","female","woman","girl"];
const MALN=["ryan","thomas","alfie","elliot","ethan","noah","oliver","guy","davis","tony","jason","eric","andrew","brian","christopher","roger","steffan","brandon","jacob","william","darren","duncan","ken","neil","tim","connor","liam","prabhat","abeo","wayne","mitchell","james","george","mark","david","ravi","daniel","arthur","rishi","fred","alex","tom","aaron","gordon","lee","reed","rocko","eddy","grandpa","ralph","albert","junior","aditya","chilemba","elimu","luke","jack","harry","male","man","boy"];
const reWord=a=>new RegExp("\\b("+a.join("|")+")\\b","i");
const FEMR=reWord(FEMN), MALR=reWord(MALN);
function vGender(v){const k=(CFG().vg||{})[v.name];if(k)return k;const n=v.name.replace(/[()_\-]/g," ");if(/\bfemale\b/i.test(n))return"f";if(/\bmale\b/i.test(n))return"m";const f=FEMR.test(n),m=MALR.test(n);return f&&!m?"f":m&&!f?"m":"?"}
const vQual=v=>/natural|neural|online|premium|enhanced|google/i.test(v.name)?1:0;
const vReg=v=>(v.lang.replace("_","-").split("-")[1]||"").toUpperCase();
/* Wer zuerst kommt, wählt zuerst – Hauptfiguren vorn */
const VORDER=["Emma","Lena","James","Liam","Priya","Chloe","Ben","Ngozi","Wei Ling","Ravi","Sara","Waiter","Investor","Moderator","Dr Okafor","Ms Taylor"];
/* Stimmhöhe je Figur (relativ); zusätzlich globaler Regler – Standard heller */
const VPITCH={Emma:1.12,Lena:1.06,Chloe:1.16,Priya:1.1,Ngozi:1.04,"Wei Ling":1.2,Sara:1.1,"Ms Taylor":1.04,James:0.98,Liam:1.06,Ben:1.1,Ravi:0.94,Investor:0.92,Moderator:1.0,"Dr Okafor":0.92,Waiter:1.02};
function loadVoices(){voices=window.speechSynthesis?speechSynthesis.getVoices().filter(v=>/^en/i.test(v.lang)):[];assignVoices()}
function assignVoices(){VMAP={};const used={};const names=Object.keys(SPK()).sort((a,b)=>{const i=VORDER.indexOf(a),j=VORDER.indexOf(b);return(i<0?99:i)-(j<0?99:j)});
 names.forEach(who=>{const p=SPK()[who];if(!p)return;
  const ov=(CFG().vmap||{})[who];const fixed=ov&&voices.find(v=>v.name===ov);if(fixed){VMAP[who]=fixed;used[fixed.name]=(used[fixed.name]||0)+1;return}
  let lang=CFG().accent&&CFG().accent!=="auto"?CFG().accent:p.lang;const reg=(lang.split("-")[1]||"").toUpperCase();
  let best=null,bs=-1e9;voices.forEach(v=>{const g=vGender(v),r=vReg(v);let s=0;
   s+=g===p.g?120:g==="?"?0:-400;                       // Geschlecht hat Vorrang
   s+=r===reg?50:(reg==="CA"&&r==="US")?25:(["IE","NG","SG","IN","ZA"].includes(reg)&&r==="GB")?20:5;
   s+=vQual(v)*15; s-=(used[v.name]||0)*45;              // möglichst jede Figur eine eigene Stimme
   if(s>bs){bs=s;best=v}});
  if(best){VMAP[who]=best;used[best.name]=(used[best.name]||0)+1}})}
if(window.speechSynthesis){loadVoices();speechSynthesis.onvoiceschanged=loadVoices}
function voiceOf(who){if(!voices.length)loadVoices();return VMAP[who]||null}
function pitchOf(who){const sp=SPK()[who]||{};const vv=VMAP[who];const mis=vv&&sp.g==="f"&&vGender(vv)==="m";const base=(VPITCH[who]||1)*(mis&&sp.g==="f"?1.22:1),g=(CFG().pitch||1.1);const v=VMAP[who];
 /* Teilen sich zwei Figuren eine Stimme, wird der Unterschied in der Tonhöhe verstärkt */
 let shared=0;if(v)for(const k in VMAP)if(VMAP[k]===v)shared++;const spread=shared>1?(base-1)*1.4+1:base;
 return Math.max(.6,Math.min(1.45,spread*g))}
function voiceTable(){return Object.keys(SPK()).filter(w=>VORDER.includes(w)).sort((a,b)=>VORDER.indexOf(a)-VORDER.indexOf(b)).map(w=>{const cur=VMAP[w];const p=SPK()[w];
 return `<tr><td><b>${w}</b><br><small>${p.g==="f"?"♀":"♂"} ${p.lang}</small></td><td><select data-vm="${w}" style="max-width:240px"><option value="">automatisch${cur?" ("+cur.name.replace(/Microsoft |Google | Online \(Natural\)/g,"").slice(0,28)+")":""}</option>${voices.map(v=>`<option value="${v.name.replace(/"/g,"&quot;")}" ${(CFG().vmap||{})[w]===v.name?"selected":""}>${{f:"♀",m:"♂","?":"·"}[vGender(v)]} ${v.name.slice(0,40)} (${v.lang})</option>`).join("")}</select></td><td><button class="vt" data-vt="${w}" style="border:0;background:#F2A900;border-radius:50%;width:32px;height:32px">🔊</button></td></tr>`}).join("")}
function bindVoiceTable(root,saveFn){root.querySelectorAll("[data-vm]").forEach(s=>s.onchange=()=>{const c=CFG();c.vmap=c.vmap||{};if(s.value)c.vmap[s.dataset.vm]=s.value;else delete c.vmap[s.dataset.vm];saveFn();assignVoices()});
 root.querySelectorAll("[data-vt]").forEach(b=>b.onclick=()=>{const w=b.dataset.vt;sayAs("Hello, this is "+w+". Nice to meet you!",w,"B1")})}
function sayAs(text,who,level,end){if(!window.speechSynthesis){end&&end();return}speechSynthesis.cancel();
 const p=SPK()[who]||{lang:"en-GB",g:"f"};const u=new SpeechSynthesisUtterance(text);const v=voiceOf(who);
 if(v){u.voice=v;u.lang=v.lang}else u.lang=p.lang;u.rate=(RATEOF(level))*(CFG().rate||1);u.pitch=pitchOf(who);
 u.onend=()=>end&&end();u.onerror=()=>end&&end();speechSynthesis.speak(u)}

function markWrong(who,saveFn){const v=VMAP[who];const sp=SPK()[who];if(!v||!sp)return;const c=CFG();c.vg=c.vg||{};c.vg[v.name]=sp.g==="f"?"m":"f";if(c.vmap)delete c.vmap[who];saveFn&&saveFn();assignVoices()}
function voiceLabel(who){const v=VMAP[who];if(!v)return "Standardstimme des Geräts";return v.name.replace(/Microsoft |Google | Online \(Natural\)/g,"").replace(/ - English.*$/,"")+" · "+v.lang}
function voiceCheckRows(saveFn){return Object.keys(SPK()).filter(w=>VORDER.slice(0,10).includes(w)).sort((a,b)=>VORDER.indexOf(a)-VORDER.indexOf(b)).map(w=>{const p=SPK()[w];
 return `<tr><td style="padding:4px 6px"><b>${w}</b> ${p.g==="f"?"♀":"♂"}<br><small style="color:#5B6675">${(p.city||"").replace(/[\u{1F1E6}-\u{1F1FF}]/gu,"")}</small></td><td style="padding:4px 6px;font-size:13px" data-vl="${w}">${voiceLabel(w)}</td><td style="padding:4px 6px;white-space:nowrap"><button data-vt="${w}" style="border:0;background:#F2A900;border-radius:50%;width:34px;height:34px">🔊</button> <button data-vw="${w}" style="border:2px solid #E3E7EE;background:#fff;border-radius:10px;padding:5px 9px">${p.g==="f"?"klingt männlich":"klingt weiblich"} → andere</button></td></tr>`}).join("")}
function bindVoiceCheck(root,saveFn){root.querySelectorAll("[data-vt]").forEach(b=>b.onclick=()=>sayAs("Hello, this is "+b.dataset.vt+". Nice to meet you!",b.dataset.vt,"B1"));
 root.querySelectorAll("[data-vw]").forEach(b=>b.onclick=()=>{const w=b.dataset.vw;markWrong(w,saveFn);root.querySelectorAll("[data-vl]").forEach(td=>td.textContent=voiceLabel(td.dataset.vl));sayAs("Hello, this is "+w+". Is this better?",w,"B1")})}

function speak(text,who,level,onend){ if(!window.speechSynthesis){ toast("Ihr Browser unterstützt keine Sprachausgabe."); return; } sayAs(text,who||"Emma",level,onend); }
function stopSpeak(){ if(window.speechSynthesis) speechSynthesis.cancel(); }
window.FIBE_say=(t,w,l)=>speak(t,w||"Emma",l||"B1");

/* ---------- Aufnahme + Spracherkennung ---------- */
const SR = window.SpeechRecognition||window.webkitSpeechRecognition;
async function recordInto(box,target,level){
  const btn=$(".rec",box), out=$(".out",box), aud=$("audio",box);
  if(btn.classList.contains("on")){ btn._stop&&btn._stop(); return; }
  let stream; try{ stream=await navigator.mediaDevices.getUserMedia({audio:true}); }
  catch(e){ out.innerHTML='<span class="hint">⚠️ Kein Mikrofonzugriff. Bitte im Browser erlauben (Schloss-Symbol in der Adresszeile).</span>'; return; }
  const chunks=[]; let mr=null;
  try{ mr=new MediaRecorder(stream); mr.ondataavailable=e=>chunks.push(e.data);
    mr.onstop=()=>{ const blob=new Blob(chunks,{type:mr.mimeType||"audio/webm"}); aud.src=URL.createObjectURL(blob); aud.style.display="block"; stream.getTracks().forEach(t=>t.stop()); };
    mr.start(); }catch(e){}
  let rec=null, heard="";
  if(SR && settings.sr!=="off"){ rec=new SR(); rec.lang=(settings.accent&&settings.accent!=="auto")?settings.accent:"en-GB"; rec.interimResults=false; rec.maxAlternatives=3; rec.continuous=true;
    rec.onresult=e=>{ for(let i=e.resultIndex;i<e.results.length;i++){ heard+=" "+e.results[i][0].transcript; } };
    rec.onerror=()=>{}; try{rec.start();}catch(e){rec=null;} }
  btn.classList.add("on"); btn.textContent="⏹ Stopp";
  out.innerHTML='<span class="hint">🎙️ Sprechen Sie jetzt …</span>';
  const stop=()=>{ btn.classList.remove("on"); btn.textContent="🎙️ Aufnehmen"; clearTimeout(btn._to);
    if(mr&&mr.state!=="inactive") mr.stop(); else stream.getTracks().forEach(t=>t.stop());
    if(rec){ rec.onend=()=>feedback(out,target,heard); try{rec.stop();}catch(e){feedback(out,target,heard);} }
    else out.innerHTML='<span class="hint">Hören Sie Ihre Aufnahme an und vergleichen Sie sie mit dem Vorbild (🔊). Automatische Aussprache-Rückmeldung gibt es in Chrome, Edge und Safari.</span>'; };
  btn._stop=stop; btn._to=setTimeout(stop, Math.max(6000, target.split(" ").length*900+4000));
}
function feedback(out,target,heard){
  const T=norm(target).split(" ").filter(Boolean), H=norm(heard).split(" ").filter(Boolean);
  if(!H.length){ out.innerHTML='<span class="hint">Ich habe nichts verstanden – bitte etwas lauter und näher am Mikrofon versuchen.</span>'; return; }
  // LCS für Wortabgleich
  const m=T.length,n=H.length, L=Array.from({length:m+1},()=>Array(n+1).fill(0));
  for(let i=m-1;i>=0;i--) for(let j=n-1;j>=0;j--) L[i][j]= T[i]===H[j]?1+L[i+1][j+1]:Math.max(L[i+1][j],L[i][j+1]);
  const hit=new Set(); let i=0,j=0; while(i<m&&j<n){ if(T[i]===H[j]){hit.add(i);i++;j++;} else if(L[i+1][j]>=L[i][j+1]) i++; else j++; }
  const sc=Math.round(hit.size/m*100);
  const words=target.split(/\s+/).map((w,k)=>`<span class="wd ${hit.has(k)?"ok":"no"}">${esc(w)}</span>`).join(" ");
  const msg= sc>=90?"Ausgezeichnet! 🏆": sc>=70?"Sehr gut! 👍": sc>=50?"Gut – rote Wörter noch einmal üben.":"Noch einmal: erst anhören, dann langsam nachsprechen.";
  out.innerHTML=`<div class="score">${sc} %</div><div>${words}</div><div class="hint">Erkannt: „${esc(heard.trim())}“ – ${msg}</div>`;
  if(sc>=70) addXP(5);
  const hist=store.get("speakhist",[]); hist.push({t:Date.now(),s:sc}); store.set("speakhist",hist.slice(-300));
}
function speakBox(sentence,who,level){
  const id="sp"+Math.random().toString(36).slice(2,8);
  return `<div class="sp" id="${id}"><div class="row"><button class="say" data-say="${esc(sentence)}" data-who="${esc(who)}" data-lv="${level}" title="Anhören">🔊</button><span class="target">${esc(sentence)}</span></div>
  <div class="row" style="margin-top:8px"><button class="rec" data-rec="${id}" data-t="${esc(sentence)}" data-lv="${level}">🎙️ Aufnehmen</button><audio controls style="display:none;height:34px"></audio></div><div class="out" style="margin-top:6px"></div></div>`;
}

/* ---------- Seiten ---------- */
const SKY=`<svg class="sky" viewBox="0 0 340 120" fill="#fff"><rect x="0" y="70" width="26" height="50"/><rect x="30" y="40" width="18" height="80"/><polygon points="39,10 44,40 34,40"/><rect x="52" y="60" width="30" height="60"/><rect x="86" y="25" width="22" height="95"/><rect x="92" y="10" width="10" height="15"/><rect x="112" y="55" width="40" height="65"/><circle cx="175" cy="70" r="28" fill="none" stroke="#fff" stroke-width="4"/><rect x="172" y="70" width="6" height="50"/><rect x="210" y="30" width="24" height="90"/><polygon points="222,0 228,30 216,30"/><rect x="238" y="50" width="34" height="70"/><rect x="276" y="35" width="20" height="85"/><rect x="300" y="65" width="40" height="55"/></svg>`;

function home(){
  const lv=["A1","A2","B1","B2","C1"]; let h=`<section class="hero">${SKY}<h1>Fit in… Business English</h1><p>30 Lektionen von den ersten Schritten bis C1 – mit Stimmen aus London, New York, Dublin, Toronto, Sydney, Bangalore, Lagos und Singapur. Hören, nachsprechen, aufnehmen, besser werden.</p>
  <div class="levels">${lv.map(l=>`<span class="pill" style="--lv:${LVCOL[l]}">${l}</span>`).join("")}</div></section>
  <div class="note" style="margin-top:14px">💡 <b>Tipp:</b> Am besten funktioniert der Kurs in <b>Microsoft Edge</b> (natürlich klingende Stimmen in vielen Akzenten) oder <b>Google Chrome</b> (Spracherkennung). Über ⚙️ stellen Sie Tempo und Akzent ein.</div>`;
  lv.forEach(L=>{
    h+=`<h2 class="sec"><span class="pill" style="--lv:${LVCOL[L]}">${L}</span> ${({A1:"Einstieg",A2:"Grundlagen",B1:"Selbstständig",B2:"Sicher",C1:"Souverän"})[L]}</h2><div class="grid">`;
    D.lessons.filter(x=>x.level===L).forEach(x=>{ h+=`<a class="lcard" style="--lv:${LVCOL[L]}" href="#/l/${x.n}"><div class="n">Lektion ${x.n} · ${L}</div><h3>${esc(x.title)}</h3><div class="de">${esc(x.de)}</div><div class="bar"><i style="width:${pct(x.n)}%"></i></div></a>`; });
    D.exams.filter(e=>D.lessons.find(x=>x.n===e.after).level===L).forEach(e=>{ h+=`<a class="lcard exam" style="--lv:var(--gold)" href="#/x/${e.id}"><div class="n">nach Lektion ${e.after} · ${e.level}</div><h3>📝 ${e.name}</h3><div class="de">${e.minutes} Minuten · Hören, Lesen, Sprachbausteine, Schreiben, Sprechen</div></a>`; });
    h+=`</div>`;
  });
  app.innerHTML=h;
}

function lesson(n,tab){
  const L=D.lessons.find(x=>x.n===n); if(!L){home();return;}
  document.documentElement.style.setProperty("--lv",LVCOL[L.level]);
  const tabs=[["vocab","📖 Wortschatz"],["dialog","🎧 Dialog"],["grammar","✏️ Grammatik"],["order","🧩 Satzbau"],["speak","🎙️ Sprechen"],["culture","🌍 Kultur"]];
  tab=tab||"vocab"; const p=prog[n]||{};
  let h=`<div class="lhead"><span class="pill">${L.level}</span> <span class="hint">Lektion ${n} von 30</span><h1>${esc(L.title)}</h1><div class="de">${esc(L.de)}</div><ul class="goals">${L.goals.map(g=>`<li>${md(g)}</li>`).join("")}</ul></div>
  <nav class="tabs">${tabs.map(([k,t])=>`<a class="tab ${k===tab?"on":""}" href="#/l/${n}/${k}">${t}${p[k]?'<span class="done">✅</span>':""}</a>`).join("")}</nav><div id="pane"></div>
  <div class="nav">${n>1?`<a class="btn sec" href="#/l/${n-1}">← Lektion ${n-1}</a>`:"<span></span>"}<a class="btn sec" href="#/">Übersicht</a>${n<30?`<a class="btn" href="#/l/${n+1}">Lektion ${n+1} →</a>`:"<span></span>"}</div>`;
  app.innerHTML=h; const pane=$("#pane");
  ({vocab,dialog,grammar,order,speak:speakTab,culture})[tab](L,pane);
  window.scrollTo(0,0);
}

function vocab(L,pane){
  const pairs=shuffle(L.vocab.map((v,i)=>[v[0],v[1],i])).slice(0,6);
  pane.innerHTML=`<div class="panel"><h3>Karteikarten</h3><p class="hint">Karte antippen = Übersetzung · 🔊 = anhören</p><div class="cards">${L.vocab.map(v=>`<div><div class="flip"><div class="in"><div class="f">${esc(v[0])}</div><div class="b">${esc(v[1])}</div></div></div><div class="row" style="justify-content:center;margin-top:4px"><button class="say" data-say="${esc(v[0].replace(/\s*\(.*?\)/g,"").split(" / ")[0])}" data-who="Emma" data-lv="${L.level}">🔊</button></div></div>`).join("")}</div></div>
  <div class="panel"><h3>Memory-Match</h3><p class="hint">Englisch links, Deutsch rechts – finden Sie die Paare!</p><div class="match"><div id="mL" style="display:grid;gap:8px"></div><div id="mR" style="display:grid;gap:8px"></div></div><div class="row" style="margin-top:10px"><button class="btn sec" id="again">🔀 Neue Runde</button></div></div>`;
  pane.querySelectorAll(".flip").forEach(f=>f.onclick=()=>f.classList.toggle("on"));
  let sel=null, found=0;
  const mL=$("#mL"), mR=$("#mR");
  mL.innerHTML=pairs.map(p=>`<button class="chip" data-k="${p[2]}" data-s="L">${esc(p[0])}</button>`).join("");
  mR.innerHTML=shuffle(pairs).map(p=>`<button class="chip" data-k="${p[2]}" data-s="R">${esc(p[1])}</button>`).join("");
  pane.querySelectorAll(".chip").forEach(c=>c.onclick=()=>{
    if(!sel || sel.dataset.s===c.dataset.s){ pane.querySelectorAll(".chip.sel").forEach(x=>x.classList.remove("sel")); sel=c; c.classList.add("sel"); return; }
    if(sel.dataset.k===c.dataset.k){ sel.classList.remove("sel"); sel.classList.add("ok"); c.classList.add("ok"); found++; sel=null; if(found===pairs.length) mark(L.n,"vocab"); }
    else { c.classList.add("no"); setTimeout(()=>c.classList.remove("no"),400); sel.classList.remove("sel"); sel=null; }
  });
  $("#again").onclick=()=>vocab(L,pane);
}

function dialog(L,pane){
  const sp=D.speakers;
  pane.innerHTML=`<div class="panel"><h3>🎧 Hören Sie zu</h3><p class="hint">${md(L.setting)}</p>
  <div class="row"><button class="btn" id="playAll">▶ Ganzen Dialog abspielen</button><button class="btn sec" id="stop">⏹</button><label class="row hint"><input type="checkbox" id="hideT"> Text verbergen (Hörtraining)</label></div>
  <div class="dlg" id="dlg">${L.dialogue.map((d,i)=>`<div class="line" data-i="${i}"><button class="say" data-say="${esc(d[1])}" data-who="${esc(d[0])}" data-lv="${L.level}">🔊</button><div class="who">${esc(d[0])}<small>${esc((sp[d[0]]||{}).city||"")}</small></div><div class="txt">${esc(d[1])}</div></div>`).join("")}</div></div>
  <div class="panel"><h3>Haben Sie alles verstanden?</h3>${L.comp.map((q,qi)=>`<div class="q" data-a="${q.a}"><b>${qi+1}. ${esc(q.q)}</b><div class="opts">${q.opts.map((o,oi)=>`<button class="opt" data-i="${oi}">${esc(o)}</button>`).join("")}</div></div>`).join("")}</div>`;
  let idx=0, run=false;
  const lines=[...pane.querySelectorAll(".line")];
  function next(){ lines.forEach(l=>l.classList.remove("now")); if(!run||idx>=L.dialogue.length){run=false;return;}
    lines[idx].classList.add("now"); lines[idx].scrollIntoView({block:"nearest",behavior:"smooth"});
    const d=L.dialogue[idx]; idx++; speak(d[1],d[0],L.level,()=>setTimeout(next,350)); }
  $("#playAll").onclick=()=>{ idx=0; run=true; next(); };
  $("#stop").onclick=()=>{ run=false; stopSpeak(); lines.forEach(l=>l.classList.remove("now")); };
  $("#hideT").onchange=e=>$("#dlg").classList.toggle("hide",e.target.checked);
  let right=0, answered=0;
  pane.querySelectorAll(".q").forEach(q=>q.querySelectorAll(".opt").forEach(o=>o.onclick=()=>{
    if(q._done) return; q._done=1; answered++;
    const ok=+o.dataset.i===+q.dataset.a; o.classList.add(ok?"ok":"no"); if(!ok) q.querySelectorAll(".opt")[q.dataset.a].classList.add("ok"); else right++;
    if(answered===L.comp.length){ toast(`${right} von ${L.comp.length} richtig`); if(right>=L.comp.length-1) mark(L.n,"dialog"); }
  }));
}

function gapsHTML(items,cls){ return items.map((g,i)=>{ const parts=g.s.split("___");
  return `<div class="gap" data-i="${i}"><b>${i+1}.</b> ${esc(parts[0])}<input class="${cls||""}" autocomplete="off" autocapitalize="off" spellcheck="false">${esc(parts[1]||"")}</div>`; }).join(""); }
function checkGaps(root,items){ let r=0; root.querySelectorAll(".gap").forEach(el=>{ const g=items[+el.dataset.i], inp=$("input",el);
  const ok=g.a.some(a=>norm(a)===norm(inp.value)); inp.classList.toggle("ok",ok); inp.classList.toggle("no",!ok); if(ok) r++;
  let s=$(".sol",el); if(!ok){ if(!s){ s=document.createElement("span"); s.className="sol"; el.appendChild(s);} s.textContent="→ "+g.a[0]; } else if(s) s.remove(); }); return r; }

function grammar(L,pane){
  const G=L.grammar;
  pane.innerHTML=`<div class="panel"><h3>✏️ ${md(G.title)}</h3><div class="rule">${md(G.expl)}</div>
  <table class="g"><tr>${G.head.map(h=>`<th>${esc(h)}</th>`).join("")}</tr>${G.table.map(r=>`<tr>${r.map(c=>`<td>${md(c)}</td>`).join("")}</tr>`).join("")}</table></div>
  <div class="panel"><h3>Lückentext</h3><p class="hint">Ergänzen Sie und klicken Sie auf „Prüfen“. Groß-/Kleinschreibung ist egal.</p><div id="gaps">${gapsHTML(L.gaps)}</div><div class="row" style="margin-top:10px"><button class="btn" id="chk">Prüfen</button><span id="res" class="score"></span></div></div>`;
  $("#chk").onclick=()=>{ const r=checkGaps($("#gaps"),L.gaps); $("#res").textContent=`${r} / ${L.gaps.length}`; if(r>=L.gaps.length-1) mark(L.n,"grammar"); };
}

function order(L,pane){
  pane.innerHTML=`<div class="panel"><h3>🧩 Bringen Sie die Wörter in die richtige Reihenfolge</h3><p class="hint">Tippen Sie die Wörter nacheinander an. Antippen in der Antwortzeile nimmt ein Wort zurück.</p><div id="ord"></div></div>`;
  const root=$("#ord"); let solved=0;
  L.order.forEach((s,i)=>{ const words=s.split(" "); const box=document.createElement("div"); box.style.margin="14px 0";
    box.innerHTML=`<b>${i+1}.</b><div class="tiles ans"></div><div class="tiles src">${shuffle(words.map((w,k)=>[w,k]),i*7+L.n).map(([w,k])=>`<button class="tile" data-k="${k}">${esc(w)}</button>`).join("")}</div><div class="row"><button class="say" data-say="${esc(s)}" data-who="Emma" data-lv="${L.level}">🔊</button><span class="msg hint"></span></div>`;
    root.appendChild(box);
    const ans=$(".ans",box), msg=$(".msg",box);
    const check=()=>{ const got=[...ans.children].map(t=>t.textContent).join(" "); if(ans.children.length===words.length){
      if(norm(got)===norm(s)){ msg.innerHTML="✅ Richtig!"; ans.style.borderColor="var(--ok)"; if(!box._ok){box._ok=1; solved++; if(solved===L.order.length) mark(L.n,"order");} }
      else { msg.innerHTML="❌ Noch nicht – versuchen Sie es nochmal."; ans.style.borderColor="var(--bad)"; } } else { msg.textContent=""; ans.style.borderColor=""; } };
    box.querySelectorAll(".src .tile").forEach(t=>t.onclick=()=>{ const c=t.cloneNode(true); t.classList.add("used"); c.onclick=()=>{ c.remove(); t.classList.remove("used"); check(); }; ans.appendChild(c); check(); });
  });
}

function speakTab(L,pane){
  const lena = L.dialogue.filter(d=>d[0]==="Lena").map(d=>d[1]).slice(0,3);
  pane.innerHTML=`<div class="panel"><h3>🎙️ Nachsprechen und aufnehmen</h3><p class="hint">1. Mit 🔊 anhören · 2. 🎙️ Aufnehmen und laut sprechen · 3. Rückmeldung lesen und eigene Aufnahme anhören. Grüne Wörter wurden erkannt, rote noch nicht. Ihre Aufnahmen bleiben auf Ihrem Gerät.</p>
  ${L.speak.map(s=>speakBox(s,"Emma",L.level)).join("")}</div>
  ${lena.length?`<div class="panel"><h3>🎭 Spielen Sie Lena!</h3><p class="hint">Sprechen Sie Lenas Sätze aus dem Dialog – mit dem passenden Tempo.</p>${lena.map(s=>speakBox(s,"Lena",L.level)).join("")}</div>`:""}
  <div class="panel"><h3>📝 ${esc(L.task.title)}</h3><p>${md(L.task.text)}</p><textarea placeholder="Schreiben Sie hier …"></textarea><div class="row" style="margin-top:8px"><span class="hint" id="wc">0 Wörter</span><button class="btn sec" id="mdl">Musterlösung zeigen</button><button class="btn" id="readMine">🔊 Meinen Text vorlesen lassen</button></div><div class="reveal" id="model">${md(L.task.model)}</div>
  <div style="margin-top:10px">${speakBox("", "Lena", L.level).replace('class="target"','class="target mine"')}</div></div>`;
  const ta=$("textarea",pane); ta.value=store.get("txt"+L.n,"");
  const upd=()=>{ $("#wc").textContent=(ta.value.trim()?ta.value.trim().split(/\s+/).length:0)+" Wörter"; store.set("txt"+L.n,ta.value);
    const mine=pane.querySelector(".mine"); mine.textContent=ta.value.trim()||"(Ihr Text erscheint hier – dann aufnehmen)"; const rb=mine.closest(".sp").querySelector(".rec"); rb.dataset.t=ta.value.trim(); mine.closest(".sp").querySelector(".say").dataset.say=ta.value.trim(); };
  ta.oninput=upd; upd();
  $("#mdl").onclick=()=>$("#model").classList.toggle("on");
  $("#readMine").onclick=()=>speak(ta.value||"Please write something first.","Lena",L.level);
  pane._speakDone=0;
  pane.addEventListener("click",e=>{ if(e.target.classList.contains("rec")){ pane._speakDone++; if(pane._speakDone>=3) mark(L.n,"speak"); }});
}

function culture(L,pane){
  const C=L.culture, v=C.video;
  pane.innerHTML=`<div class="panel culture"><h3>🌍 ${esc(C.title)}</h3><p>${md(C.text)}</p><button class="btn sec" id="readC">🔊 Vorlesen</button>
  <a class="vid" href="${v.url}" target="_blank" rel="noopener"><div class="play">▶</div><div><b>${esc(v.speaker)}: „${esc(v.title)}“</b><br><small>Original-Video · ${esc(v.country)} · ${esc(v.min)} · ted.com – Untertitel & Tempo im Player einstellbar</small></div></a>
  <h3>Ihre Kulturaufgabe</h3><p>${md(C.task)}</p><textarea placeholder="Notizen und Antworten …"></textarea>
  <div class="row" style="margin-top:8px"><button class="btn" id="sol">Lösung anzeigen</button></div><div class="reveal" id="csol">${md(C.solution)}</div></div>`;
  const ta=$("textarea",pane); ta.value=store.get("cul"+L.n,""); ta.oninput=()=>store.set("cul"+L.n,ta.value);
  $("#readC").onclick=()=>speak(C.text.replace(/\*/g,""), L.level==="A1"||L.level==="A2"?"Emma":"Emma", L.level);
  $("#sol").onclick=()=>{ $("#csol").classList.add("on"); mark(L.n,"culture"); };
}

/* ---------- Klausuren ---------- */
function exam(id,part){
  const E=D.exams.find(e=>e.id===id); if(!E){home();return;}
  document.documentElement.style.setProperty("--lv","#C99000");
  let plays=0;
  const mc=(items,name)=>items.map((q,qi)=>`<div class="q" data-a="${q.a}" data-g="${name}"><b>${qi+1}. ${esc(q.q)}</b><div class="opts">${q.opts.map((o,oi)=>`<button class="opt" data-i="${oi}">${esc(o)}</button>`).join("")}</div></div>`).join("");
  app.innerHTML=`<div class="lhead" style="--lv:var(--gold)"><span class="badge">📝 ${E.level}</span> <span class="hint">${E.minutes} Minuten · nach Lektion ${E.after}</span><h1>${E.name}</h1><p>${md(E.intro)}</p>
  <div class="note">Arbeiten Sie die Teile in Ruhe durch. Hören und Sprachbausteine werden sofort ausgewertet; Schreiben und Sprechen vergleichen Sie mit den Musterlösungen (auch im Lösungsheft).</div></div>
  <div class="panel" id="listen"><h3>🎧 ${esc(E.listening.title)}</h3><p class="hint">${md(E.listening.info)} Sie können den Text höchstens zweimal abspielen.</p>
   <div class="row"><button class="btn" id="play">▶ Abspielen (<span id="pl">2</span>×)</button></div><div class="dlg hide" id="edlg">${E.listening.script.map(d=>`<div class="line"><div class="who">${esc(d[0])}</div><div class="txt">${esc(d[1])}</div></div>`).join("")}</div>${mc(E.listening.items,"L")}<button class="btn sec" id="showS">Transkript anzeigen</button></div>
  <div class="panel" id="read"><h3>📖 ${esc(E.reading.title)}</h3><p class="hint">${md(E.reading.info)}</p><div class="rule" style="white-space:pre-wrap">${esc(E.reading.text)}</div>${mc(E.reading.items,"R")}</div>
  <div class="panel" id="lang"><h3>✏️ ${esc(E.language.title)}</h3><p class="hint">${md(E.language.info)}</p><div id="egaps">${gapsHTML(E.language.items)}</div><div class="row"><button class="btn" id="echk">Prüfen</button><span class="score" id="eres"></span></div></div>
  <div class="panel" id="write"><h3>📝 ${esc(E.writing.title)}</h3><p>${md(E.writing.task)}</p><textarea style="min-height:220px"></textarea><div class="row" style="margin-top:8px"><span class="hint" id="ewc">0 Wörter</span><button class="btn sec" id="emdl">Musterlösung</button></div><div class="reveal" id="emodel">${md(E.writing.model)}</div></div>
  <div class="panel" id="speak"><h3>🎙️ ${esc(E.speaking.title)}</h3>${E.speaking.tasks.map((t,i)=>`<div class="sp"><p><b>Aufgabe ${i+1}:</b> ${md(t)}</p><div class="row"><button class="rec" data-rec="x${i}" data-t="${esc(E.speaking.model[i])}" data-lv="C1" data-free="1">🎙️ Aufnehmen</button><audio controls style="display:none;height:34px"></audio></div><div class="out"></div><button class="btn sec" data-rv="${i}" style="margin-top:6px">Mustertext anzeigen</button><div class="reveal" id="rv${i}">${md(E.speaking.model[i])}</div></div>`).join("")}</div>
  <div class="panel"><h3>🏁 Ergebnis</h3><div id="sum" class="hint">Beantworten Sie die Aufgaben – die automatisch auswertbaren Teile erscheinen hier.</div><div class="nav"><a class="btn sec" href="#/">Übersicht</a></div></div>`;
  app.querySelectorAll(".sp").forEach((b,i)=>b.id="x"+i);
  const script=E.listening.script, lines=[...app.querySelectorAll("#edlg .line")];
  $("#play").onclick=()=>{ if(plays>=2) return; plays++; $("#pl").textContent=2-plays; if(plays>=2) $("#play").disabled=true;
    let k=0; const nx=()=>{ lines.forEach(l=>l.classList.remove("now")); if(k>=script.length) return; lines[k].classList.add("now"); const d=script[k++]; speak(d[1],d[0],E.level.slice(0,2),()=>setTimeout(nx,300)); }; nx(); };
  $("#showS").onclick=()=>$("#edlg").classList.toggle("hide");
  const score={L:0,R:0,C:0};
  const sum=()=>{ $("#sum").innerHTML=`Hören: <b>${score.L}/5</b> · Lesen: <b>${score.R}/5</b> · Sprachbausteine: <b>${score.C}/10</b><br>Schreiben und Sprechen bewerten Sie mit dem Raster im Lösungsheft.`; };
  app.querySelectorAll(".q").forEach(q=>q.querySelectorAll(".opt").forEach(o=>o.onclick=()=>{ if(q._d) return; q._d=1; const ok=+o.dataset.i===+q.dataset.a;
    o.classList.add(ok?"ok":"no"); if(!ok) q.querySelectorAll(".opt")[q.dataset.a].classList.add("ok"); else score[q.dataset.g]++; sum(); }));
  $("#echk").onclick=()=>{ score.C=checkGaps($("#egaps"),E.language.items); $("#eres").textContent=score.C+" / 10"; sum(); };
  const ta=$("#write textarea"); ta.value=store.get("ex"+id,""); const wc=()=>{$("#ewc").textContent=(ta.value.trim()?ta.value.trim().split(/\s+/).length:0)+" Wörter"; store.set("ex"+id,ta.value);}; ta.oninput=wc; wc();
  $("#emdl").onclick=()=>$("#emodel").classList.toggle("on");
  app.querySelectorAll("[data-rv]").forEach(b=>b.onclick=()=>$("#rv"+b.dataset.rv).classList.toggle("on"));
  if(part){ const el=document.getElementById(part); if(el) setTimeout(()=>el.scrollIntoView({behavior:"smooth"}),100); } else window.scrollTo(0,0);
}

/* ---------- Ereignisse ---------- */
document.addEventListener("click",e=>{
  const s=e.target.closest("[data-say]"); if(s){ e.preventDefault(); const t=s.dataset.say; if(t) speak(t,s.dataset.who,s.dataset.lv); return; }
  const r=e.target.closest("[data-rec]"); if(r){ const box=document.getElementById(r.dataset.rec); if(!r.dataset.t){toast("Bitte zuerst einen Text schreiben.");return;}
    if(r.dataset.free){ freeRecord(box,r); } else recordInto(box,r.dataset.t,r.dataset.lv); }
});
async function freeRecord(box,btn){ // Prüfungs-Sprechen: Aufnahme ohne Satzvorgabe, Transkript zur Selbstkontrolle
  const out=$(".out",box), aud=$("audio",box);
  if(btn.classList.contains("on")){ btn._stop(); return; }
  let stream; try{ stream=await navigator.mediaDevices.getUserMedia({audio:true}); }catch(e){ out.innerHTML='<span class="hint">⚠️ Kein Mikrofonzugriff.</span>'; return; }
  const chunks=[]; const mr=new MediaRecorder(stream); mr.ondataavailable=e=>chunks.push(e.data);
  mr.onstop=()=>{ aud.src=URL.createObjectURL(new Blob(chunks,{type:mr.mimeType})); aud.style.display="block"; stream.getTracks().forEach(t=>t.stop()); }; mr.start();
  let heard="", rec=null; if(SR){ rec=new SR(); rec.lang="en-GB"; rec.continuous=true; rec.onresult=e=>{ for(let i=e.resultIndex;i<e.results.length;i++) heard+=" "+e.results[i][0].transcript; }; try{rec.start();}catch(e){} }
  const t0=Date.now(); btn.classList.add("on"); btn.textContent="⏹ Stopp";
  btn._stop=()=>{ btn.classList.remove("on"); btn.textContent="🎙️ Aufnehmen"; mr.stop(); if(rec) try{rec.stop();}catch(e){}
    const sec=Math.round((Date.now()-t0)/1000); setTimeout(()=>{ const w=heard.trim()?heard.trim().split(/\s+/).length:0;
      out.innerHTML=`<div class="hint">⏱ ${sec} Sekunden${w?` · ca. ${w} Wörter · ${Math.round(w/Math.max(sec,1)*60)} Wörter/Minute`:""}</div>${heard.trim()?`<div style="margin-top:4px"><b>So hat der Computer Sie verstanden:</b> ${esc(heard.trim())}</div>`:""}<div class="hint">Hören Sie Ihre Aufnahme an und bewerten Sie sie mit dem Raster im Lösungsheft.</div>`; },600); };
}

/* Einstellungen */
function openSettings(){
  loadVoices(); const box=$("#settings");
  const acc=[["auto","Automatisch (je nach Person)"],["en-GB","British English"],["en-US","American English"],["en-IE","Irish English"],["en-CA","Canadian English"],["en-AU","Australian English"],["en-IN","Indian English"],["en-NG","Nigerian English"],["en-SG","Singapore English"]];
  const have=new Set(voices.map(v=>v.lang.replace("_","-")));
  box.innerHTML=`<div class="box"><h3>⚙️ Einstellungen</h3>
  <label>Sprechtempo: <span id="rv">${Math.round((settings.rate||1)*100)} %</span> <span class="hint">(wird mit dem Niveau kombiniert: A1 langsamer, C1 natürlich)</span></label><input type="range" min="0.6" max="1.3" step="0.05" value="${settings.rate||1}" id="rate">
  <label>Stimmhöhe: <span id="pv">${Math.round(settings.pitch*100)} %</span> <span class="hint">(höher = heller)</span></label><input type="range" min="0.8" max="1.4" step="0.05" value="${settings.pitch}" id="pitch">
  <label>Akzent der Stimmen</label><select id="acc">${acc.map(([k,t])=>`<option value="${k}" ${settings.accent===k?"selected":""}>${t}${k!=="auto"&&!have.has(k)?" (auf diesem Gerät nicht verfügbar)":""}</option>`).join("")}</select>
  <label>Stimmen der Personen</label><p class="hint" style="margin:2px 0">Jede Person bekommt nach Möglichkeit eine eigene Stimme passenden Geschlechts (♀/♂). Bei Bedarf hier von Hand zuordnen.</p><table style="width:100%;font-size:14px">${voiceTable()}</table><p style="font-size:13px;margin:6px 0 2px"><b>Schnellkorrektur:</b></p><table id="vcs" style="width:100%;font-size:14px">${voiceCheckRows()}</table>
  <label>Spracherkennung</label><select id="sr"><option value="auto">an (wenn verfügbar)</option><option value="off" ${settings.sr==="off"?"selected":""}>aus (nur Aufnahme)</option></select>
  <p class="hint">Gefundene englische Stimmen auf diesem Gerät: ${voices.length}. ${SR?"Spracherkennung verfügbar ✅":"Spracherkennung in diesem Browser nicht verfügbar – nutzen Sie Chrome, Edge oder Safari."}</p>
  <div class="row"><button class="btn" id="test">🔊 Testen</button><button class="btn sec" id="reset">Fortschritt zurücksetzen</button><span class="spacer"></span><button class="btn sec" id="close">Schließen</button></div></div>`;
  box.classList.add("on");
  $("#rate").oninput=e=>{ settings.rate=+e.target.value; $("#rv").textContent=Math.round(settings.rate*100)+" %"; store.set("settings",settings); };
  $("#acc").onchange=e=>{ settings.accent=e.target.value; store.set("settings",settings); assignVoices(); };
  $("#pitch").oninput=e=>{ settings.pitch=+e.target.value; $("#pv").textContent=Math.round(settings.pitch*100)+" %"; store.set("settings",settings); };
  bindVoiceTable(box,()=>store.set("settings",settings)); bindVoiceCheck($("#vcs"),()=>store.set("settings",settings));
  $("#sr").onchange=e=>{ settings.sr=e.target.value; store.set("settings",settings); };
  $("#test").onclick=()=>speak("Good morning! Welcome to Fit in Business English.","Emma","B1");
  $("#reset").onclick=()=>{ if(confirm("Fortschritt und XP wirklich löschen?")){ prog={}; xp=0; store.set("prog",prog); store.set("xp",0); $("#xp").textContent="⭐ 0 XP"; route(); } };
  $("#close").onclick=()=>box.classList.remove("on");
}
$("#gear").onclick=openSettings;
$("#xp").textContent="⭐ "+xp+" XP";

function route(){
  stopSpeak(); document.documentElement.style.removeProperty("--lv");
  const h=location.hash.replace(/^#\/?/,"").split("/");
  if(h[0]==="l") lesson(+h[1],h[2]); else if(h[0]==="x") exam(h[1],h[2]); else home();
}
window.addEventListener("hashchange",route); route();
})();
