const $=id=>document.getElementById(id),L=(k,d)=>{try{return JSON.parse(localStorage.getItem(k))||d}catch{return d}},S=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v))}catch{}};
const day=(()=>{const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')})();
const hash=s=>[...s].reduce((h,c)=>Math.imul(h^c.charCodeAt(0),16777619)>>>0,2166136261);
const rng=s=>()=>{s|=0;s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};
const shuf=(a,r)=>{a=[...a];for(let i=a.length-1;i>0;i--){const j=Math.floor(r()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a};
const norm=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
const mk=(t,c,h)=>{const e=document.createElement(t);if(c)e.className=c;if(h!=null)e.innerHTML=h;return e};
const copy=async(t,el,ok)=>{try{await navigator.clipboard.writeText(t);el.textContent=ok}catch{prompt('Copia o resumo:',t)}};
const left=()=>{const n=new Date(),m=new Date(n.getFullYear(),n.getMonth(),n.getDate()+1)-n,p=x=>String(x).padStart(2,'0');return p(m/36e5|0)+':'+p(m/6e4%60|0)+':'+p(m/1e3%60|0)};

/* ---- Botões Quiz / Pilotdle ---- */
const tabs=document.querySelectorAll('.tabs button');
function show(v){['quiz','pilotdle'].forEach(x=>$(x).hidden=x!==v);tabs.forEach(b=>{const on=b.dataset.v===v;b.classList.toggle('on',on);b.setAttribute('aria-pressed',on)});history.replaceState(null,'','#'+v)}
tabs.forEach(b=>b.onclick=()=>show(b.dataset.v));
const mark=(c,d)=>document.querySelectorAll(c).forEach(e=>e.textContent=d?'✓':'');
addEventListener('scroll',()=>$('nav').classList.toggle('sc',scrollY>20));

/* ---- Quiz: 5 perguntas por dia ---- */
const N=5,qs=shuf(PERGUNTAS.map((_,i)=>i),rng(hash('q'+day))).slice(0,N).map(i=>{const [t,o,c]=PERGUNTAS[i],r=rng(hash(t+day));
 const ord=shuf(o.map((_,k)=>k),r);return{t,o:ord.map(k=>o[k]),c:ord.indexOf(c)}});
let Q=L('pa_quiz',{hist:[],pts:0});
if(Q.day!==day)Q={hist:Q.hist||[],pts:Q.pts||0,day,idx:0,res:[],t0:0};
let sel=-1,t0=Date.now();
function drawQuiz(){
 const done=Q.idx>=N;$('qbody').hidden=done;$('qdone').hidden=!done;
 $('qn').textContent='PERGUNTA '+Math.min(Q.idx+1,N)+' / '+N;
 const d=$('dots');d.innerHTML='';for(let i=0;i<N;i++){if(i)d.append(mk('u',Q.res[i-1]?'g':''));d.append(mk('b',i<Q.res.length?(Q.res[i]?'g':'r'):i===Q.idx?'c':''))}
 const g=$('grid');g.innerHTML='';const h=Q.hist.slice(-21);
 for(let i=0;i<21;i++)g.append(mk('i',i<h.length?(h[i]?'g':'r'):(i===h.length&&!done?'y':'')));
 $('pts').textContent=Q.pts+' pts';$('hits').textContent=Q.res.filter(Boolean).length+'/'+Q.res.length;
 mark('.st-quiz',done);
 if(done)return;const q=qs[Q.idx];$('qtext').textContent=q.t;const o=$('opts');o.innerHTML='';sel=-1;$('submit').disabled=true;t0=Date.now();
 q.o.forEach((x,i)=>{const b=mk('button','opt','<span>'+'ABCD'[i]+')</span> '+x);b.onclick=()=>{sel=i;o.querySelectorAll('.opt').forEach((e,k)=>e.classList.toggle('sel',k===i));$('submit').disabled=false};o.append(b)})}
$('submit').onclick=()=>{if(sel<0)return;const q=qs[Q.idx],ok=sel===q.c,bs=document.querySelectorAll('.opt');
 bs.forEach((b,i)=>{b.disabled=true;b.classList.remove('sel');if(i===q.c)b.classList.add('ok');else if(i===sel)b.classList.add('no')});$('submit').disabled=true;
 if(ok)Q.pts+=100+Math.max(0,50-Math.round((Date.now()-t0)/1000)*3);
 Q.res.push(ok);Q.hist.push(ok);Q.hist=Q.hist.slice(-21);Q.idx++;S('pa_quiz',Q);setTimeout(drawQuiz,1300)};
$('share').onclick=()=>copy('Pista Aberta · Quiz F1 '+day+'\n'+Q.res.map(x=>x?'🟩':'🟥').join('')+'⬜'.repeat(N-Q.res.length)+'\n'+Q.res.filter(Boolean).length+'/'+N+' · '+Q.pts+' pts',$('shmsg'),'Resumo copiado!');
setInterval(()=>{$('cd').textContent=left()},1000);$('cd').textContent=left();

/* ---- Pilotdle: 1 piloto por dia ---- */
const P=PILOTOS.map(a=>({n:a[0],f:a[1],e:a[2],c:a[3],i:new Date().getFullYear()-+a[4].slice(0,4)-(new Date()<new Date(new Date().getFullYear()+a[4].slice(4))?1:0),s:a[5],w:a[6]}));
const T=P[hash('p'+day)%P.length];let D=L('pa_pd',{stats:{j:0,v:0,seq:0,last:''}});
if(D.day!==day)D={stats:D.stats,day,g:[],end:false,win:false};
P.forEach(p=>$('dl').append(Object.assign(mk('option'),{value:p.n})));
const cmp=(a,b,t)=>a===b?['g',a]:[Math.abs(a-b)<=t?'y':'b',a+(a<b?' ↑':' ↓')];
function rowOf(p){const r=[['b',p.n]];r[0]=[p.n===T.n?'g':'b',p.n];
 return[r[0],[p.f===T.f?'g':'b','<img alt="'+p.f+'" src="https://flagcdn.com/w40/'+p.f+'.png">'],[p.e===T.e?'g':'b',p.e],cmp(p.c,T.c,5),cmp(p.i,T.i,2),cmp(p.s,T.s,2),cmp(p.w,T.w,3)]}
function drawPd(){const R=$('rows');R.innerHTML='';
 for(let i=0;i<6;i++){const w=mk('div','rw');const p=P.find(x=>x.n===D.g[i]);(p?rowOf(p):Array(7).fill(['','&nbsp;'])).forEach(c=>w.append(mk('div',c[0],c[1])));R.append(w)}
 const s=D.stats;$('s1').textContent=s.j;$('s2').textContent=s.j?Math.round(100*s.v/s.j)+'%':'0%';$('s3').textContent=s.seq;
 $('s4').textContent=D.end?(D.win?D.g.length:'X')+'/6':'–/6';mark('.st-pd',D.end);
 $('inp').disabled=$('go').disabled=$('try').disabled=D.end;
 $('pmsg').textContent=D.end?(D.win?'Acertaste! Era '+T.n+'. Volta amanhã para um novo piloto.':'Era '+T.n+'. Volta amanhã para um novo piloto.'):''}
function guess(){const p=P.find(x=>norm(x.n)===norm($('inp').value));if(!p){$('pmsg').textContent='Escolhe um piloto da lista.';return}
 if(D.g.includes(p.n)){$('pmsg').textContent='Já tentaste este piloto.';return}
 D.g.push(p.n);$('inp').value='';
 if(p.n===T.n||D.g.length>=6){D.end=true;D.win=p.n===T.n;const s=D.stats;s.j++;if(D.win){s.v++;s.seq=s.last===yest()?s.seq+1:1}else s.seq=0;s.last=day}
 S('pa_pd',D);drawPd()}
const yest=()=>{const d=new Date();d.setDate(d.getDate()-1);return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')};
$('go').onclick=guess;$('inp').onkeydown=e=>{if(e.key==='Enter')guess()};
$('try').onclick=()=>{const f=P.filter(p=>!D.g.includes(p.n));$('inp').value=f[Math.floor(Math.random()*f.length)].n};
$('how').onclick=()=>$('dlg').showModal();
$('pshare').onclick=()=>{if(!D.end){$('pmsg').textContent='Termina o jogo de hoje para partilhar.';return}
 const m=D.g.map(n=>{const r=rowOf(P.find(x=>x.n===n));return r.map(c=>c[0]==='g'?'🟩':c[0]==='y'?'🟨':'⬛').join('')});
 copy('Pista Aberta · Pilotdle '+day+' '+(D.win?D.g.length:'X')+'/6\n'+m.join('\n'),$('pshare'),'Resumo copiado!')};

drawQuiz();drawPd();show(location.hash==='#pilotdle'?'pilotdle':'quiz');
