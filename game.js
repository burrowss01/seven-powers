// Seven Powers: the screen. Rules live in rules.js, computer players in bots.js.
{
const $=id=>document.getElementById(id),D=DIP,TK=TALK,{POWERS,NAMES,PROV,pv}=D;
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const COAST={nc:'north coast',sc:'south coast',ec:'east coast'};
const full=l=>PROV[pv(l)].n+(l[3]==='/'?' ('+COAST[l.slice(4)]+')':'');
const kind=t=>t==='A'?'Army':'Fleet';
const at=l=>{const p=PROV[pv(l)];return l[3]==='/'&&p.c?p.c[l.slice(4)]:[p.x,p.y]};
const col=p=>`var(--${p})`;
const DARK={ENG:1,GER:1,AUS:1,ITA:1};
const GLYPH={A:'<rect x="-12.5" y="-11.5" width="25" height="23" rx="6" /><g class="g"><path d="M-9.5 1.6L6.6-6.9l2.3 4.2L-7.4 5.8z"/><path d="M-3 3.5L-10 8" /><circle cx="-1.6" cy="3.4" r="4.4"/></g>',
F:'<circle r="13"/><g class="g"><path d="M-9.6 2.4H9.8L7 7.4H-7.2z"/><path d="M-5.6 1.2V-2H5.8V1.2zM-3.6-3v-4.6h2.6V-3zM1-3v-4.6h2.6V-3z"/></g>'};
function token(u,extra=''){
  const ink=u.p==='FRA'||u.p==='TUR'||u.p==='RUS'?'#10292e':'#fff';
  return`<g fill="${col(u.p)}" stroke="${extra||'#0b2227'}" stroke-width="${extra?3:1.8}">`+GLYPH[u.t].replace('class="g"',`fill="${ink}" stroke="${ink}" stroke-width="1" stroke-linejoin="round"`).replace('r="4.4"',`r="4.4" fill="${col(u.p)}" stroke-width="2.2"`)+'</g>';
}
const STAR='<svg class="star" viewBox="-10 -10 20 20" role="img" aria-label="Supply centre"><path d="M0-9.5L2.35-3.2 9-2.9 3.8 1.2 5.6 7.7 0 4 -5.6 7.7 -3.8 1.2 -9-2.9 -2.35-3.2z"/></svg>';
const pip=u=>`<svg class="pip" viewBox="-15 -15 30 30">${token(u)}</svg>`;

/* ---------- game record: setup plus every phase's orders; states are replayed from it ---------- */
let G=null,hist=[],mind=null,view=null; // view: index into hist when looking back, null when live
let draft={},sel=null,mode='M',tmp=null,tab='orders',busy=false,ref=null,synced=false,sampler,chat=null,notice='',saving=false,again=false;
// Outside Claude nobody can write the ministers' letters, so everything about them is hidden.
const ALONE=!(window.claude&&window.claude.use);
if(ALONE){sampler=null;$('tab-letters').hidden=true}
const compose={},wait={};let barred=false; // letters being typed; requests under way, by power or 'mail'
const KEY='seven-powers-game';
const live=()=>hist[hist.length-1].st;
function rebuild(){
  let st=D.newGame();mind=JSON.parse(JSON.stringify(G.mind));hist=[{st}];if(!G.talk)G.talk=TK.fresh();recall(0);
  for(const o of G.log){const r=D.step(st,o);mind=BOTS.feel(mind,st,r.report,r.state);hist[hist.length-1].report=r.report;st=r.state;hist.push({st});recall(hist.length-1)}
}
// Letters change feelings in ways a replay cannot redo, so those are kept turn by turn.
function recall(t){const a=G.talk.att[t];if(a){let i=0;for(const p of POWERS)for(const q of POWERS)if(p!==q)mind.att[p][q]=a[i++]/100}}
function note(){if(G.talk.on)G.talk.att[G.log.length]=POWERS.flatMap(p=>POWERS.filter(q=>q!==p).map(q=>Math.round(mind.att[p][q]*100)))}
function save(cloud=true){
  G.at=Date.now();G.draft=draft;
  try{localStorage.setItem(KEY,JSON.stringify(G))}catch(e){}
  if(cloud)push();
}
async function push(){
  if(!ref||!synced)return;if(saving){again=true;return}
  saving=true;try{await ref.set(JSON.parse(JSON.stringify({...G,log:G.log.map(a=>a.join(';'))})))}catch(e){}
  saving=false;if(again){again=false;push()}
}
const thaw=g=>g&&g.v===1&&POWERS.includes(g.me)&&Array.isArray(g.log)?{...JSON.parse(JSON.stringify(g)),log:g.log.map(a=>typeof a==='string'?(a?a.split(';'):[]):a)}:null;
function adopt(g){hush();const same=G&&G.id===g.id;if(!same)chat=null;G=g;draft=g.draft||{};sel=tmp=null;view=null;rebuild();closeDlg();draw();if(!same)home()}
(async()=>{ // follow the person between their devices when the page is allowed to
  try{
    const c=window.claude;if(!c||!c.use)return;
    const[d,u]=await Promise.all([c.use('db'),c.use('user')]);if(!d||!u)return;
    const id=await u.id();if(!id)return;
    ref=d.doc('data/users/'+id+'/game');let first=true;
    ref.onSnapshot(s=>{
      if(s.metadata.hasPendingWrites)return;
      const g=s.exists?thaw(s.data()):null;
      const sure=!s.metadata.fromCache;if(sure)synced=true;
      // a game started here before the saved one arrived must not bury it
      if(first&&sure&&g&&G&&g.id!==G.id&&!G.log.length&&g.log.length&&!busy)adopt(g);
      else if(g&&(!G||g.at>G.at)&&!busy){if(!G||g.id!==G.id||g.log.length!==G.log.length||JSON.stringify(g.draft)!==JSON.stringify(G.draft)||JSON.stringify(g.talk)!==JSON.stringify(G.talk))adopt(g)}
      else if(first&&!s.metadata.fromCache&&G&&(!g||G.at>g.at))push();
      if(!s.metadata.fromCache)first=false;
    },()=>{ref=null});
  }catch(e){}
})();

/* ---------- map drawing ---------- */
const svg=$('map'),NS='http://www.w3.org/2000/svg';
svg.innerHTML=`<g id="world"><rect x="-900" y="-900" width="3200" height="3000" fill="#164b56"/>
<g>${D.IDS.filter(D.isSea).map(k=>`<path class="zone" data-p="${k}" d="${PROV[k].d}"/>`).join('')}</g>
<clipPath id="frame"><rect width="${MAP.w}" height="${MAP.h}"/></clipPath>
<g clip-path="url(#frame)" pointer-events="none"><path class="wl" d="${MAP.coast}" stroke="#2a6f7b" stroke-width="22"/><path class="wl" d="${MAP.coast}" stroke="#3b8590" stroke-width="13"/><path class="wl" d="${MAP.coast}" stroke="#5ba3aa" stroke-width="5.5"/></g>
<path class="neutral" d="${MAP.neutral}"/>
<g id="provs">${D.IDS.filter(k=>!D.isSea(k)).map(k=>`<path class="prov" id="p-${k}" data-p="${k}" d="${PROV[k].d}"/>`+(PROV[k].s?`<path class="strait" data-p="${k}" d="${PROV[k].s}"/>`:'')).join('')}</g>
<rect width="${MAP.w}" height="${MAP.h}" fill="none" stroke="#0d323b" stroke-width="3" pointer-events="none"/>
<g id="hot"></g><g id="labs"></g><g id="scs"></g><g id="arrows"></g><g id="units"></g></g>`;
const world=$('world');
let Z=1,X=0,Y=0,fitZ=1;
const px=n=>n/Z;                                   // screen pixels to map units
const R=()=>Math.max(11.5,Math.min(21,17*Math.sqrt(Z)));  // unit half-size in screen pixels
function clamp(){const w=svg.clientWidth,h=svg.clientHeight,mw=MAP.w*Z,mh=MAP.h*Z;
  X=mw<=w?(w-mw)/2:Math.min(24,Math.max(w-mw-24,X));Y=mh<=h?(h-mh)/2:Math.min(24,Math.max(h-mh-24,Y))}
let raf=0,lastZ=0;
function cam(){clamp();if(!raf)raf=requestAnimationFrame(()=>{raf=0;world.setAttribute('transform',`translate(${X} ${Y}) scale(${Z})`);if(Math.abs(Z-lastZ)>1e-6){lastZ=Z;scaled()}})}
function limits(){fitZ=Math.min(svg.clientWidth/MAP.w,svg.clientHeight/MAP.h)||.3;return[fitZ,Math.max(3.2,fitZ*3)]}
function zoomAt(z,cx,cy){const[a,b]=limits();z=Math.max(a,Math.min(b,z));X=cx-(cx-X)*z/Z;Y=cy-(cy-Y)*z/Z;Z=z;cam()}
function lookAt(ls,z){limits();const p=ls.map(at),cx=p.reduce((s,q)=>s+q[0],0)/p.length,cy=p.reduce((s,q)=>s+q[1],0)/p.length;Z=Math.max(fitZ,z);X=svg.clientWidth/2-cx*Z;Y=svg.clientHeight/2-cy*Z;cam()}
function home(){limits();const w=svg.clientWidth,h=svg.clientHeight;if(w>700&&h>420){Z=fitZ;X=Y=0;cam()}else{const l=G?D.HOME[G.me]:['MUN'];lookAt(l,Math.max(fitZ,Math.min(1.05,h/520)))}}

// Things that keep their size on screen are redrawn when the zoom changes.
const meas=document.createElement('canvas').getContext('2d');
function scaled(){labels();centresDraw();arrows();for(const g of $('units').children)place(g)}
function place(g){const k=R()/13/Z*(g.dataset.k||1);g.style.transform=`translate(${g.dataset.x}px,${g.dataset.y}px) scale(${k})`}
function shown(){return view===null?live():hist[view].st}
function labels(){
  const st=shown(),f=Math.max(10.5,Math.min(15,11.5*Math.sqrt(Z)));meas.font=`700 ${f}px "Alegreya Sans",sans-serif`;
  $('labs').innerHTML=D.IDS.map(k=>{const p=PROV[k],sea=D.isSea(k),n=p.n,room=(sea?2.6:2.25)*p.r*Z;
    const t=meas.measureText(n).width<room?n:k[0]+k.slice(1).toLowerCase(),o=st.owner[k];
    return`<text class="lab${sea?' sea':DARK[o]?' dark':''}" x="${p.x}" y="${p.y+px(R()+f*.95)}" font-size="${px(sea?f*1.05:f)}">${t}</text>`}).join('');
}
function centresDraw(){
  const st=shown(),occ=new Set(st.units.map(u=>pv(u.l))),gone=new Set(st.out.map(u=>pv(u.l))),r=px(Math.max(6.6,Math.min(11,9*Math.sqrt(Z))));
  const star=(x,y,r)=>{let s='';for(let i=0;i<10;i++){const a=-Math.PI/2+i*Math.PI/5,q=i%2?r*.42:r;s+=(i?'L':'M')+(x+q*Math.cos(a)).toFixed(2)+' '+(y+q*Math.sin(a)).toFixed(2)}return s+'z'};
  $('scs').innerHTML=D.SCS.map(k=>{let x=PROV[k].x,y=PROV[k].y;if(occ.has(k)){x+=px(R()*1.02);y-=px(R()*.95)}else if(gone.has(k))x-=px(R()*1.1);
    return`<g pointer-events="none"><circle cx="${x}" cy="${y}" r="${r*1.3}" fill="#10292e" stroke="#ffd34d" stroke-width="${r*.17}"/><path d="${star(x,y,r)}" fill="#ffd34d"/></g>`}).join('');
  $('units').after($('scs'));
}
function drawBoard(glide){
  const st=shown();
  for(const k of D.IDS)if(!D.isSea(k))$('p-'+k).style.fill=st.owner[k]?`color-mix(in srgb,${col(st.owner[k])} 78%,#e9e7da)`:'var(--land)';
  const box=$('units');world.classList.toggle('glide',!!glide);
  const old=new Map([...box.children].map(g=>[g.dataset.id,g])),keep=new Set();
  const list=[...st.units.map(u=>({...u,id:u.l})),...st.out.map(u=>({...u,id:u.l+'!',lost:true}))];
  const moved=glide||{};
  for(const u of list){
    const key=u.p+u.t+u.id,was=moved[u.l]&&!u.lost?u.p+u.t+moved[u.l]:key;
    let g=old.get(was);if(!g||keep.has(g)){g=document.createElementNS(NS,'g');g.setAttribute('class','tok');box.append(g)}
    keep.add(g);u.g=g;u.key=key;
  }
  for(const u of list){const g=u.g,[x,y]=at(u.l);g.dataset.id=u.key;const off=u.lost?26:0;g.dataset.x=x+off;g.dataset.y=y-off*.8;g.dataset.k=u.lost?.85:1;
    const mineSel=sel&&view===null&&(u.lost?st.phase==='R':true)&&sel===u.l;g.innerHTML=token(u,mineSel?'#fff':u.lost?'#ff7a5f':'');place(g)}
  for(const g of old.values())if(!keep.has(g))g.remove();
  labels();centresDraw();
}
function arrows(){
  const st=shown(),out=[];let list=[];
  if(view!==null)list=hist[view].report.map(r=>({...r}));
  else if(st.phase==='M')for(const l in draft){const u=st.units.find(u=>u.l===l),o=u&&D.parse(draft[l]);if(!o||o.k==='H')continue;
    const w=o.who&&D.unitAt(st,o.who);list.push({p:u.p,t:u.t,l,k:o.k,to:o.to,who:o.who,ok:true,plan:true,cv:u.t==='A'&&o.k==='M'&&!D.armyAdj[l].has(o.to)})}
  else if(st.phase==='R')for(const l in draft){const o=D.parse(draft[l]);if(o)list.push({p:G.me,l,k:o.k,to:o.to,ok:true,plan:true})}
  else for(const l in draft){const o=D.parse(draft[l]);if(o)list.push({p:G.me,l:o.to||l,t:o.t,k:o.k,ok:true,plan:true})}
  const jam=new Set(view===null?clashes().map(c=>c.to):[]),rr=px(R()),w=px(Math.max(2.6,Math.min(4.6,3.8*Math.sqrt(Z))));
  const line=(a,b,s,e)=>{const dx=b[0]-a[0],dy=b[1]-a[1],d=Math.hypot(dx,dy)||1;s=Math.min(s,d*.4);e=Math.min(e,d*.4);return[[a[0]+dx*s/d,a[1]+dy*s/d],[b[0]-dx*e/d,b[1]-dy*e/d]]};
  const head=(a,b,c)=>{const t=Math.atan2(b[1]-a[1],b[0]-a[0]),h=w*3.1,q=n=>[b[0]-h*Math.cos(t+n),b[1]-h*Math.sin(t+n)].map(v=>v.toFixed(1)).join(' ');return`<path d="M${b[0].toFixed(1)} ${b[1].toFixed(1)}L${q(.48)}L${q(-.48)}z" fill="${c}" stroke="#0b2227" stroke-width="${w*.3}" stroke-linejoin="round" pointer-events="none"/>`};
  const stroke=(d,c,dash,o)=>`<path class="arr" d="${d}" stroke="#0b2227" stroke-width="${w*1.65}" opacity="${o*.9}"${dash?` stroke-dasharray="${dash}"`:''}/><path class="arr" d="${d}" stroke="${c}" stroke-width="${w}" opacity="${o}"${dash?` stroke-dasharray="${dash}"`:''}/>`;
  const P=q=>q.map((p,i)=>(i?'L':'M')+p[0].toFixed(1)+' '+p[1].toFixed(1)).join('');
  const route=r=>{ // a convoyed army is drawn through the fleets that carry it
    const f=list.filter(c=>c.k==='C'&&c.who===pv(r.l)&&c.to===pv(r.to)).map(c=>at(c.l)),a=at(r.l);f.sort((p,q)=>Math.hypot(p[0]-a[0],p[1]-a[1])-Math.hypot(q[0]-a[0],q[1]-a[1]));return[a,...f,at(r.to)]};
  const mid={};
  for(const r of list)if((r.k==='M'||r.k==='R')&&r.to){
    const pts=route(r),c=r.plan?(jam.has(pv(r.to))?'#ff7a5f':'#fff'):col(r.p),n=pts.length,[s0]=line(pts[0],pts[1],rr*1.15,0),[pe,e1]=line(pts[n-2],pts[n-1],0,view===null||!r.ok||r.k==='R'?rr*.9:rr*.35);
    const q=[s0,...pts.slice(1,-1),e1];mid[pv(r.l)]=n>2?pts[1]:[(s0[0]+e1[0])/2,(s0[1]+e1[1])/2];
    const base=line(q[q.length-2],e1,0,w*2);out.push(stroke(P([...q.slice(0,-1),base[1]]),c,r.ok?'':`${w*2.2} ${w*2.4}`,1)+head(q[q.length-2],e1,c));
    if(!r.ok){const m=n>2?pts[1]:[e1[0]*.8+s0[0]*.2,e1[1]*.8+s0[1]*.2],k=w*1.7;out.push(`<path class="arr" d="M${m[0]-k} ${m[1]-k}L${m[0]+k} ${m[1]+k}M${m[0]+k} ${m[1]-k}L${m[0]-k} ${m[1]+k}" stroke="#0b2227" stroke-width="${w*2.2}"/><path class="arr" d="M${m[0]-k} ${m[1]-k}L${m[0]+k} ${m[1]+k}M${m[0]+k} ${m[1]-k}L${m[0]-k} ${m[1]+k}" stroke="#ff7a5f" stroke-width="${w*1.1}"/>`)}
  }
  for(const r of list){
    if(r.k==='S'||(r.k==='C'&&!r.plan&&!r.ok)||r.k==='C'&&!mid[r.who]){const u=D.unitAt(st,r.who);if(!u)continue;
      const tgt=r.to?(mid[r.who]||at(r.to)):at(u.l),[a,b]=line(at(r.l),tgt,rr*1.1,r.to?0:rr*1.25);
      out.unshift(stroke(P([a,b]),r.plan?'#fff':col(r.p),`${w*.1} ${w*2}`,r.ok?1:.45)+`<circle cx="${b[0]}" cy="${b[1]}" r="${w*1.5}" fill="${r.plan?'#fff':col(r.p)}" stroke="#0b2227" stroke-width="${w*.4}" opacity="${r.ok?1:.45}"/>`)}
    if(r.k==='B'){const[x,y]=at(r.l);if(r.plan)out.push(`<g transform="translate(${x} ${y}) scale(${R()/13/Z})">${token({p:r.p,t:r.t},'#fff')}</g>`);else out.push(`<circle class="arr" cx="${x}" cy="${y}" r="${rr*1.5}" stroke="#fff" stroke-width="${w}"/>`)}
    if(r.k==='X'||(r.k==='X'&&!r.plan)){const[x,y]=at(r.l),k=rr*1.05;out.push(`<path class="arr" d="M${x-k} ${y-k}L${x+k} ${y+k}M${x+k} ${y-k}L${x-k} ${y+k}" stroke="#0b2227" stroke-width="${w*2.4}"/><path class="arr" d="M${x-k} ${y-k}L${x+k} ${y+k}M${x+k} ${y-k}L${x-k} ${y+k}" stroke="#ff7a5f" stroke-width="${w*1.3}"/>`)}
  }
  $('arrows').innerHTML=out.join('');
  const top=view!==null&&hist[view].st.phase!=='M'||view===null&&st.phase!=='M';if(top)$('units').after($('arrows'));else $('units').before($('arrows'));
}

/* ---------- choosing orders ---------- */
// What can be tapped right now: a list of {k: province, l: place, cv, go()}
function targets(){
  if(view!==null||!G||busy)return[];
  const st=live(),me=G.me;if(st.over)return[];
  if(st.phase==='A'){
    const n=D.buildCount(st,me);if(Object.keys(draft).length>=Math.abs(n))return[];
    if(n>0)return D.sites(st,me).filter(h=>!draft[h]).map(h=>({k:h,l:h,go(){sel=h;draw()}}));
    if(n<0)return st.units.filter(u=>u.p===me&&!draft[u.l]).map(u=>({k:pv(u.l),l:u.l,go(){if(Object.keys(draft).length>=-n)return toast(`Only ${-n} to disband. Clear one first.`);draft[u.l]=u.l+' x';save();draw()}}));
    return[];
  }
  if(!sel)return[];
  if(st.phase==='R'){const u=st.out.find(x=>x.l===sel);return u?spread(u.opts.map(l=>({l})),l=>give(sel+'>'+l)):[]}
  const u=st.units.find(x=>x.l===sel);if(!u)return[];
  if(mode==='M'){const o=D.steps(u).map(l=>({l}));if(u.t==='A')for(const d of D.convoyReach(st,pv(u.l),ferries(u.l)))if(!D.armyAdj[u.l].has(d))o.push({l:d,cv:true});return spread(o,(l,t)=>{give(u.l+'-'+l);if(t.cv)carry(u.l,l)})}
  const opt=D.options(st,u);
  if(mode==='S'){
    if(!tmp)return opt.sup.map(s=>({k:s.who,l:D.unitAt(st,s.who).l,go(){pickSup(u,s)}}));
    return tmp.to.map(t=>({k:t||tmp.who,l:t||tmp.who,go(){give(pv(u.l)+' S '+tmp.who+(t?'-'+t:''))}}));
  }
  if(mode==='C'){const con=opt.con.filter(c=>D.unitAt(st,c.who).p===me).map(c=>({...c,to:c.to.filter(t=>!D.armyAdj[c.who].has(t))})).filter(c=>c.to.length);
    if(!tmp)return con.map(c=>({k:c.who,l:c.who,go(){tmp=c;draw()}}));
    return tmp.to.map(t=>({k:t,l:t,go(){give(u.l+' C '+tmp.who+'-'+t);const a=D.unitAt(st,tmp0.who);if(a&&!draft[a.l]){draft[a.l]=a.l+'-'+t;save();draw()}}}));}
  return[];
}
let tmp0=null;
const spread=(o,f)=>{const by={};for(const t of o)(by[pv(t.l)]||(by[pv(t.l)]=[])).push(t);return Object.entries(by).map(([k,a])=>({k,l:k,cv:a[0].cv,go(){if(a.length===1)f(a[0].l,a[0]);else{tmp={coasts:a.map(x=>x.l),f};draw()}}}))};
// Own fleets at sea that are free to carry the army at `from`.
const ferries=from=>new Set(live().units.filter(f=>f.p===G.me&&f.t==='F'&&D.isSea(f.l)&&(!draft[f.l]||draft[f.l].includes(' C '+from+'-'))).map(f=>f.l));
function carry(from,to){
  const f=ferries(from),prev={},q=[];let end=null;for(const s of f)if(D.fleetProvAdj[s].has(from)){prev[s]=null;q.push(s)}
  while(q.length){const s=q.shift();if(D.fleetProvAdj[s].has(to)){end=s;break}for(const x of f)if(prev[x]===undefined&&D.fleetProvAdj[s].has(x)){prev[x]=s;q.push(x)}}
  const n=[];for(let s=end;s;s=prev[s]){draft[s]=s+' C '+from+'-'+to;n.push(PROV[s].n)}
  if(n.length){save();draw();toast('Convoy ordered in the '+n.join(' and ')+'.')}
}
function pickSup(u,s){const d=draft[D.unitAt(live(),s.who).l],o=d&&D.parse(d);
  if(o&&o.k==='M'&&s.to.includes(pv(o.to)))return give(pv(u.l)+' S '+s.who+'-'+pv(o.to));
  if(s.to.length===1)return give(pv(u.l)+' S '+s.who+(s.to[0]?'-'+s.to[0]:''));
  tmp=s;draw()}
function drop(l){ // clearing a convoyed move also frees the fleets that carried it
  const o=draft[l]&&D.parse(draft[l]);delete draft[l];
  if(o&&o.k==='M')for(const f in draft)if(draft[f].includes(` C ${l}-${o.to}`))delete draft[f];
  if(o&&o.k==='C'){const a=draft[o.who]&&D.parse(draft[o.who]);if(a&&a.k==='M'&&a.to===o.to)delete draft[o.who]}
}
function give(s){tmp0=tmp;drop(sel);draft[sel]=s;sel=null;tmp=null;save();draw()}
function select(l){
  sel=l;tmp=null;mode='M';tab='orders';draw();
}
function tapProv(k,cx,cy){
  const T=targets(),hit=T.find(t=>t.k===k);if(hit)return hit.go();
  if(cx!==undefined&&T.length){let b=null,bd=30;for(const t of T){const[x,y]=at(t.l),d=Math.hypot(x*Z+X-cx,y*Z+Y-cy);if(d<bd){bd=d;b=t}}if(b&&!(k&&mineAt(k)))return b.go()}
  if(k&&view===null&&G&&!busy&&!live().over){const m=mineAt(k);if(m)return sel===m?(sel=tmp=null,draw()):select(m)}
  if(sel){sel=tmp=null;draw()}
  if(k)info(k);
}
function mineAt(k){const st=live();if(st.phase==='M'){const u=D.unitAt(st,k);return u&&u.p===G.me?u.l:null}if(st.phase==='R'){const u=st.out.find(x=>x.p===G.me&&pv(x.l)===k);return u?u.l:null}return null}
function info(k){const st=shown(),u=D.unitAt(st,k),o=st.owner[k];toast(`${PROV[k].n}${PROV[k].sc?', a supply centre':''}${o?` held by ${NAMES[o]}`:''}. ${u?`${NAMES[u.p]}'s ${kind(u.t).toLowerCase()} is here.`:''}`)}
function hot(){
  const T=targets();
  $('hot').innerHTML=T.map(t=>`<path class="hot${t.cv?' cv':''}" d="${PROV[t.k].d}"/>`).join('')+(sel&&view===null?`<path class="pickd" d="${PROV[pv(sel)].d}"/>`:'');
}

// Places that two or more of your own units are ordered to enter: [{to, from: [places]}]
function clashes(){
  const by={};for(const l in draft){const o=D.parse(draft[l]);if(o&&(o.k==='M'||o.k==='R'))(by[pv(o.to)]||(by[pv(o.to)]=[])).push(pv(l))}
  return Object.keys(by).filter(k=>by[k].length>1).map(k=>({to:k,from:by[k]}));
}
const clashText=(c,L)=>`Your units in ${listOf(c.from.map(k=>PROV[k].n))} are ${c.from.length>2?'all':'both'} heading for ${PROV[c.to].n}. ${L.phase==='R'?`They would ${c.from.length>2?'all':'both'} be disbanded.`:'Only one can get in, and if they are equally strong neither moves.'}`;

/* ---------- words ---------- */
function say(s,st){const o=D.parse(s);if(!o)return s;
  const u=w=>{const x=D.unitAt(st,w);return (x?(x.p!==G.me?NAMES[x.p]+"'s ":'')+kind(x.t).toLowerCase()+' in ':'')+PROV[w].n};
  if(o.k==='H')return'Hold';if(o.k==='M'){const x=D.unitAt(st,o.at);return(x&&x.t==='A'&&!D.armyAdj[o.at].has(pv(o.to))?'Sail to ':'Move to ')+full(o.to)}
  if(o.k==='S')return o.to?`Support ${u(o.who)} into ${PROV[o.to].n}`:`Support ${u(o.who)} to hold`;
  if(o.k==='C')return`Convoy the army in ${PROV[o.who].n} to ${PROV[o.to].n}`;
  if(o.k==='R')return'Retreat to '+full(o.to);if(o.k==='X')return'Disband';if(o.k==='B')return`Build ${o.t==='A'?'an army':'a fleet'}`+(o.to[3]==='/'?' on the '+COAST[o.to.slice(4)]:'')}
function tell(r){ // one resolved order, and why it failed
  const n=PROV[pv(r.l)].n;let a='',b='';
  if(r.k==='H')a='held';
  if(r.k==='M'){a='to '+full(r.to);if(!r.ok)b=r.beaten?'':r.cv?'did not land':'bounced'}
  if(r.k==='S'){a='supported '+PROV[r.who].n+(r.to?' to '+PROV[r.to].n:' in place');if(!r.ok)b=r.void?'not needed':r.beaten?'':'cut'}
  if(r.k==='C'){a=`convoyed ${PROV[r.who].n} to ${PROV[r.to].n}`;if(!r.ok&&!r.beaten)b='not used'}
  if(r.k==='R'){a='retreated to '+full(r.to);if(!r.ok){a='tried to retreat to '+full(r.to);b='disbanded'}}
  if(r.k==='X')a='disbanded';if(r.k==='B')a='new '+kind(r.t).toLowerCase();
  if(r.beaten)b='driven out';
  return{n,a,b};
}
const listOf=a=>a.length<2?a.join(''):a.slice(0,-1).join(', ')+' and '+a[a.length-1];
function headlines(i){
  const h=hist[i],n=hist[i+1]&&hist[i+1].st,me=G.me,out=[];if(!n)return out;
  const mine=h.report.filter(r=>r.p===me);
  if(h.st.phase==='M'){
    const b=mine.filter(r=>r.beaten).map(r=>PROV[pv(r.l)].n);if(b.length)out.push(`You were driven out of ${listOf(b)}.`);
    const d=h.report.filter(r=>r.beaten&&r.p!==me&&h.report.some(q=>q.p===me&&q.k==='M'&&q.ok&&pv(q.to)===pv(r.l)));for(const r of d)out.push(`You drove ${NAMES[r.p]} out of ${PROV[pv(r.l)].n}.`);
    const f=mine.filter(r=>r.k==='M'&&!r.ok&&!r.beaten).map(r=>PROV[pv(r.to)].n);if(f.length)out.push(`Your move to ${listOf([...new Set(f)])} failed.`);
  }
  for(const d of G.talk.deals)if(d.end===i&&d.state==='broken')out.push(d.by===me?`You broke your word to ${NAMES[d.to]}.`:`${NAMES[d.by]} broke its word: it had promised ${vow(d)}.`);
  const g={};for(const s of D.SCS){const a=h.st.owner[s],b=n.owner[s];if(a!==b)(g[b]||(g[b]=[])).push(PROV[s].n+(a?` from ${a===me?'you':NAMES[a]}`:''))}
  if(g[me])out.push(`You gained ${listOf(g[me])}.`);
  for(const p of POWERS)if(p!==me&&g[p])out.push(`${NAMES[p]} gained ${listOf(g[p])}.`);
  for(const p of POWERS){const alive=s=>D.centres(s,p).length||s.units.some(u=>u.p===p);if(alive(h.st)&&!alive(n))out.push(`${p===me?'You are':NAMES[p]+' is'} out of the game.`)}
  return out;
}

/* ---------- panel ---------- */
function draw(glide){
  if(!G){$('when').innerHTML='';drawBoard();return}
  const st=shown(),L=live();
  $('when').innerHTML=`<b>${D.label(st)}</b><span>${view!==null?(st.phase==='M'?'What happened':st.phase==='R'?'Retreats':'Builds'):st.over?'Game over':D.phaseName(st)}${view===null&&!st.over?` as ${NAMES[G.me]}`:''}</span>`;
  $('back').disabled=view===0||(view===null&&hist.length<2);$('fwd').disabled=view===null;
  drawBoard(glide);arrows();hot();
  const LT=$('tab-letters'),nu=unread();LT.setAttribute('aria-selected',tab==='letters');LT.innerHTML='Letters'+(nu?`<b>${nu}</b>`:'');$('app').classList.toggle('chat',tab==='letters'&&!!chat);
  $('tab-orders').setAttribute('aria-selected',tab==='orders');$('tab-powers').setAttribute('aria-selected',tab==='powers');
  $('tab-orders').textContent=view!==null?'Report':L.phase==='M'?'Orders':D.phaseName(L);
  const B=$('body'),F=$('foot');if(tab==='letters'&&chat)return thread(B,F);
  F.innerHTML='';delete F.dataset.chat;
  if(tab==='powers')powers(B,st);else if(tab==='letters')letters(B);else if(view!==null)report(B);else if(L.over||out(L))over(B,F,L);else if(L.phase==='A')builds(B,L);else orders(B,L);
  if(view!==null){F.innerHTML=`<button class="go" id="cont">${L.over?'See the result':'Continue'}</button>`+(view<hist.length-1?`<button class="alt" id="rewind">Replay from here</button>`:'');
    $('cont').onclick=()=>goLive();$('rewind').onclick=()=>ask('Replay from here?',`Everything after ${D.label(hist[view].st)} will be undone, and you can give that turn's orders again.`,'Go back',()=>{hush();G.log.length=view;TK.rewind(G.talk,view);chat=null;draft={};view=null;sel=null;rebuild();save();draw()})}
  else if(!L.over&&!out(L)&&!(sel&&L.phase==='M'))sendButton(F,L);
}
const out=L=>!L.units.some(u=>u.p===G.me)&&!L.out.some(u=>u.p===G.me)&&!D.centres(L,G.me).length;
function goLive(){const from=view;view=null;sel=tmp=null;const g={};if(from!==null)for(let i=from;i<hist.length-1;i++)for(const r of hist[i].report)if((r.k==='M'||r.k==='R')&&r.ok&&r.to){const o=Object.keys(g).find(k=>g[k]&&k===r.l);g[r.to]=o?g[o]:r.l}draw(g);setTimeout(()=>world.classList.remove('glide'),800)}
function sendButton(F,L){
  const me=G.me;let t='Send orders',n;
  if(L.phase==='M'){n=L.units.filter(u=>u.p===me&&!draft[u.l]).length;if(n)t=`Send orders (${n===1?'1 unit holds':n+' units hold'})`}
  if(L.phase==='R'){t='Send retreats';n=L.out.filter(u=>u.p===me&&!draft[u.l]).length;if(n)t=`Send retreats (${n} disbanded)`}
  if(L.phase==='A'){const c=D.buildCount(L,me);t=c>0?'Send builds':'Send disbands';n=Math.abs(c)-Object.keys(draft).length;if(n>0)t+=c>0?` (${n} unused)`:` (${n} chosen for you)`}
  F.innerHTML=`<button class="go" id="send"${busy?' disabled':''}>${busy?'The other powers are deciding':t}</button>`;$('send').onclick=()=>{const c=L.phase==='A'?[]:clashes();if(c.length)ask('Send these orders?',c.map(x=>clashText(x,L)).join(' '),'Send anyway',send);else send()};
}
function orders(B,L){
  const me=G.me;
  if(sel){
    const u=(L.phase==='R'?L.out:L.units).find(x=>x.l===sel);if(!u){sel=null;return draw()}
    const T=targets(),opt=L.phase==='M'?D.options(L,u):null,can={M:T.length||mode!=='M',S:opt&&opt.sup.length,C:opt&&opt.con.some(c=>D.unitAt(L,c.who).p===me)};
    let hint='Tap a bright place on the map, or choose here.';
    if(mode==='S'&&L.phase==='M')hint=tmp?`Support the ${kind(D.unitAt(L,tmp.who).t).toLowerCase()} in ${PROV[tmp.who].n}: where?`:'Which unit should it support?';
    if(mode==='C')hint=tmp?`Carry the army in ${PROV[tmp.who].n} to where?`:'Which army should it carry?';
    if(L.phase==='R')hint=u.opts.length?'This unit was driven out. Where should it retreat?':'This unit has nowhere to go and will be disbanded.';
    let chips='';
    if(tmp&&tmp.coasts){hint='Which coast?';chips=tmp.coasts.map((l,i)=>`<button data-c="${i}">${COAST[l.slice(4)]}</button>`).join('')}
    else chips=T.map((t,i)=>`<button data-i="${i}"${PROV[t.k].sc?' class="sc"':''}>${PROV[t.k].sc?STAR:''}${tmp&&mode==='S'&&t.k===tmp.who?'Hold in '+PROV[t.k].n:PROV[t.k].n}${t.cv?' by sea':''}</button>`).join('');
    B.innerHTML=`<div class="sel">${pip(u)}<h2>${kind(u.t)} in ${full(u.l)}</h2><button class="icon" id="shut" aria-label="Close"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>`+
      (L.phase==='M'?`<div class="modes">${[['M','Move'],['S','Support'],['C','Convoy'],['H','Hold']].filter(m=>m[0]==='H'||m[0]==='M'||can[m[0]]).map(m=>`<button data-m="${m[0]}" aria-pressed="${mode===m[0]}">${m[1]}</button>`).join('')}</div>`:`<div class="modes"><button data-m="X">Disband</button></div>`)+
      `<p class="hint">${hint}</p><div class="chips">${chips}</div>`;
    $('shut').onclick=()=>{sel=tmp=null;draw()};
    B.querySelectorAll('[data-m]').forEach(b=>b.onclick=()=>{const m=b.dataset.m;if(m==='H')return give(sel+' H');if(m==='X')return give(sel+' x');mode=m;tmp=null;draw()});
    B.querySelectorAll('[data-i]').forEach(b=>b.onclick=()=>T[b.dataset.i].go());
    B.querySelectorAll('[data-c]').forEach(b=>b.onclick=()=>{const t=tmp;tmp=null;t.f(t.coasts[b.dataset.c],{})});
    return;
  }
  const list=(L.phase==='R'?L.out:L.units).filter(u=>u.p===me),jam=clashes();
  B.innerHTML=jam.map(c=>`<p class="bad" role="status">${clashText(c,L)}</p>`).join('')+`<p class="hint">${L.phase==='R'?'Tap a unit that was driven out to choose its retreat.':'Tap one of your units on the map or in this list.'}</p><ul class="rows">${list.map((u,i)=>`<li><button class="r" data-i="${i}">${pip(u)}<span>${full(u.l)}<br><small>${draft[u.l]?esc(say(draft[u.l],L)):'No order yet'}</small></span></button>${draft[u.l]?`<button class="icon" data-x="${i}" aria-label="Clear order for ${full(u.l)}"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button>`:''}</li>`).join('')}</ul>`;
  B.querySelectorAll('[data-i]').forEach(b=>b.onclick=()=>{const u=list[b.dataset.i];select(u.l);show(u.l)});
  B.querySelectorAll('[data-x]').forEach(b=>b.onclick=()=>{drop(list[b.dataset.x].l);save();draw()});
}
function builds(B,L){
  const me=G.me,n=D.buildCount(L,me),c=D.centres(L,me).length;
  if(n>0&&sel){
    const o=[...D.buildLocs(sel,'A').map(l=>['A',l]),...D.buildLocs(sel,'F').map(l=>['F',l])];
    B.innerHTML=`<div class="sel"><h2>Build in ${PROV[sel].n}</h2><button class="icon" id="shut" aria-label="Close"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div><div class="modes">${o.map(([t,l],i)=>`<button data-i="${i}">${kind(t)}${l[3]==='/'?', '+COAST[l.slice(4)]:''}</button>`).join('')}</div>`;
    $('shut').onclick=()=>{sel=null;draw()};
    B.querySelectorAll('[data-i]').forEach(b=>b.onclick=()=>{if(Object.keys(draft).length>=n){sel=null;draw();return toast(`Only ${n} to build. Clear one first.`)}const[t,l]=o[b.dataset.i];draft[sel]=`+${t} ${l}`;sel=null;save();draw()});return;
  }
  const keys=Object.keys(draft);
  B.innerHTML=`<p class="lead">You hold ${c} supply centre${c===1?'':'s'}, so you ${n>0?`may build ${n} unit${n>1?'s':''}. ${keys.length<n?'Tap a bright home centre.':''}`:n<0?`must disband ${-n} unit${n<-1?'s':''}. Tap the unit${n<-1?'s':''} to lose.`:'have nothing to change.'}</p><div class="chips">${n?targets().map((t,i)=>`<button data-t="${i}">${full(t.l)}</button>`).join(''):''}</div><ul class="rows">${keys.map((k,i)=>`<li><div class="r"><span>${full(k)}<br><small>${say(draft[k],L)}</small></span></div><button class="icon" data-x="${i}" aria-label="Clear"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button></li>`).join('')}</ul>`;
  const T=targets();B.querySelectorAll('[data-t]').forEach(b=>b.onclick=()=>T[b.dataset.t].go());
  B.querySelectorAll('[data-x]').forEach(b=>b.onclick=()=>{delete draft[keys[b.dataset.x]];save();draw()});
}
// Centres only change hands after autumn, so a report from before then says what is still to come.
function tally(i){
  const h=hist[i].st,n=hist[i+1]&&hist[i+1].st;if(!n||h.phase==='A')return'';
  if(h.season==='F')return n.phase==='R'&&i+2===hist.length?'Supply centres are counted once the retreats are over.':'';
  const s=n.units.filter(u=>u.p===G.me&&PROV[pv(u.l)].sc&&n.owner[pv(u.l)]!==G.me).map(u=>PROV[pv(u.l)].n);
  return'Supply centres, the places with a gold star, are counted after autumn, so none change hands in spring.'+(s.length?` You will gain ${listOf(s)} if your unit${s.length>1?'s are':' is'} still there then.`:'');
}
function report(B){
  const h=hist[view];let news=headlines(view);
  if(view===G.shown)for(let i=view+1;i<hist.length-1;i++)news=news.concat(headlines(i));
  const by=[G.me,...POWERS.filter(p=>p!==G.me)].map(p=>[p,h.report.filter(r=>r.p===p)]).filter(x=>x[1].length);
  const count=tally(view);
  B.innerHTML=(news.length?`<p class="lead">${news.join(' ')}</p>`:!count&&h.st.phase==='M'?'<p class="lead">No centres changed hands.</p>':'')+(count?`<p class="hint">${count}</p>`:'')+by.map(([p,a])=>`<h3 class="grp"><i style="background:${col(p)}"></i>${NAMES[p]}</h3><ul class="rows">${a.map(r=>{const t=tell(r);return`<li><div class="r" style="min-height:34px"><span>${t.n} ${t.a}</span>${t.b?`<small class="bad">${t.b}</small>`:''}</div></li>`}).join('')}</ul>`).join('');
  B.scrollTop=0;
}
function powers(B,st){
  const n=POWERS.map(p=>[p,D.centres(st,p).length,st.units.filter(u=>u.p===p).length]).sort((a,b)=>b[1]-a[1]);
  B.innerHTML=`<p class="hint">Supply centres held. The first to 18 wins.</p><div class="bars">${n.map(([p,c])=>`<div${p===G.me?' class="me"':''}><span>${NAMES[p]}</span><u><i style="width:${c/18*100}%;background:${col(p)}"></i></u><b>${c}</b></div>`).join('')}</div>`;
}
function over(B,F,L){
  const w=L.winner,mine=D.centres(L,G.me).length;
  B.innerHTML=`<h2 style="font-size:30px;margin-bottom:6px">${w===G.me?'Europe is yours':w?NAMES[w]+' wins':'Your power has fallen'}</h2><p class="lead">${w===G.me?`${NAMES[w]} holds ${mine} supply centres at the end of ${L.year}.`:w?`${NAMES[w]} holds ${D.centres(L,w).length} supply centres. You finished with ${mine}.`:`${NAMES[G.me]} has no units and no supply centres left.`}</p>`+(G.talk.diary.length?`<h3 class="grp">What they wrote in private</h3><ul class="rows">${G.talk.diary.filter(x=>hist[x.t]).slice(-40).map(x=>`<li><div class="r"><span><small>${NAMES[x.p]}, ${D.label(hist[x.t].st)}</small><br>${esc(x.x)}</span></div></li>`).join('')}</ul>`:'');
  F.innerHTML='<button class="go" id="anew">New game</button>';$('anew').onclick=setup;
}
function show(l){const[x,y]=at(l),sx=x*Z+X,sy=y*Z+Y,w=svg.clientWidth,h=svg.clientHeight;if(sx<40||sy<40||sx>w-60||sy>h-40){X+=w/2-sx;Y+=h/2-sy;cam()}}

/* ---------- letters ---------- */
const unread=()=>G?Object.values(G.talk.seen).reduce((a,b)=>a+b,0):0;
const ctx=()=>({st:live(),hist,mind,T:G.talk,me:G.me,t:G.log.length});
function vow(d,own){const o=d.order&&D.parse(d.order),to=d.to===G.me?'you':NAMES[d.to];
  if(d.kind==='peace')return'not to attack '+to;if(d.kind==='avoid')return'to stay out of '+listOf(d.places.map(k=>PROV[k].n));
  if(d.kind==='move')return`to move from ${PROV[o.at].n} to ${PROV[pv(o.to)].n}`;
  return`to support ${PROV[o.who].n}${o.to?' into '+PROV[pv(o.to)].n:' in place'} from ${PROV[o.at].n}`}
const flag=d=>d.state==='open'?(d.order?'this turn':d.left===1?'this turn':`for ${d.left} more turns`):d.state==='void'?'no longer stands':d.state;
const SORRY={not_granted:'This page has not been allowed to use Claude, so the other powers cannot write. The game still plays without letters.',sampling_disabled:'Claude is not available on this account, so the other powers cannot write. The game still plays without letters.',session_expired:'You need to sign in to Claude again before letters can be delivered.',refused:'That letter could not be answered. Try putting it another way.'};
const sorry=e=>e&&e.code==='rate_limited'?(e.reason==='usage_limit'?'You have reached your Claude usage limit, so letters must wait. You can play on without them.':'Too many letters at once. Give it a minute and try again.'):SORRY[e&&e.code]||'The letter went astray. Try again.';
function hush(){for(const k in wait){wait[k].abort();delete wait[k]}}
async function ask1(key,prompt){ // one request; null if it was overtaken by the turn, another game or a cancel
  const c=wait[key]=new AbortController(),id=G.id,t=G.log.length;notice='';draw();
  try{const a=await sampler.json(prompt,{cache:false,signal:c.signal});return wait[key]===c&&G.id===id&&G.log.length===t?a:null}
  catch(e){if(wait[key]===c&&!(e&&e.code==='cancelled')){notice=sorry(e);if(e&&(e.code==='not_granted'||e.code==='sampling_disabled'))barred=true}return null}
  finally{if(wait[key]===c)delete wait[key]}
}
const canWrite=()=>G&&!live().over&&!out(live())&&live().phase==='M';
async function mailman(){ // the ministers' own letters, once a turn
  if(!G||!G.talk.on||!sampler||barred||wait.mail||!canWrite()||G.talk.mail>=G.log.length)return;
  const c=ctx(),a=await ask1('mail',TK.mailPrompt(c));
  if(a){const got=TK.acceptMail(ctx(),a);G.talk.mail=G.log.length;for(const p of got)if(!(tab==='letters'&&chat===p))G.talk.seen[p]=(G.talk.seen[p]||0)+1;note();save();
    if(got.length)toast(`${got.length===1?'A letter has':'Letters have'} come from ${listOf(got.map(p=>NAMES[p]))}.`)}
  draw();
}
async function answer(p){
  if(wait[p]||!sampler||!canWrite())return;
  const a=await ask1(p,TK.replyPrompt(ctx(),p));
  if(a){if(TK.accept(ctx(),p,a)){if(!(tab==='letters'&&chat===p)){G.talk.seen[p]=(G.talk.seen[p]||0)+1;toast(`${NAMES[p]} has replied.`)}note();save()}else notice='The letter went astray. Try again.'}
  draw();
}
function letters(B){
  const T=G.talk,L=live();
  if(sampler===null){B.innerHTML='<p class="lead">Letters are not available here.</p><p class="hint">Claude writes for the other powers, and this view cannot reach Claude. Open the game in Claude while signed in. You can play on without letters.</p>';return}
  if(!T.on){B.innerHTML=`<p class="lead">Let the other powers write to you. They will bargain, make promises and sometimes break them.</p><p class="hint">Claude writes their letters using your own Claude allowance: one request each turn, and one for every letter you send.</p><button class="go" id="turnon"${sampler?'':' disabled'}>${sampler?'Start the letters':'Checking for Claude'}</button>`;
    $('turnon').onclick=()=>{T.on=true;note();save();draw();mailman()};return}
  const due=!barred&&canWrite()&&T.mail<G.log.length,ps=POWERS.filter(p=>p!==G.me);
  B.innerHTML=(notice?`<p class="bad">${esc(notice)}</p>`:'')+(wait.mail?'<p class="hint" role="status">The morning letters are on their way. This can take a minute, and you can carry on playing.</p>':due?`<p><button class="alt" id="fetch"${sampler?'':' disabled'}>Collect this turn's letters</button></p>`:'')+
    `<ul class="rows">${ps.map(p=>{const l=T.log[p]||[],m=l[l.length-1],n=T.seen[p]||0,dead=!TK.alive(L,p);return`<li><button class="r" data-c="${p}"><i class="sw" style="background:${col(p)}"></i><span class="cut"><b>${NAMES[p]}</b>, ${esc(TK.CAST[p].name)}<br><small>${dead?'Out of the game':wait[p]?'Writing back':m?(m.me?'You: ':'')+esc(m.x):'No letters yet'}</small></span>${n?`<em>${n}</em>`:''}</button></li>`}).join('')}</ul>`;
  if($('fetch'))$('fetch').onclick=mailman;
  B.querySelectorAll('[data-c]').forEach(b=>b.onclick=()=>{chat=b.dataset.c;notice='';draw()});
}
const START=['Shall we keep the peace between us this year?','What would you want in return for your support?','Who worries you most at the moment?'];
function thread(B,F){
  const p=chat,T=G.talk,L=live(),l=T.log[p]||[],last=l[l.length-1],ok=!barred&&canWrite()&&TK.alive(L,p)&&!!sampler;
  if(T.seen[p]){delete T.seen[p];save();$('tab-letters').innerHTML='Letters'+(unread()?`<b>${unread()}</b>`:'')}
  let when=-1;const open=TK.open(T).filter(d=>d.by===p||d.to===p);
  B.innerHTML=`<div class="sel"><button class="icon" id="shut" aria-label="All letters"><svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg></button><h2>${esc(TK.CAST[p].name)}<small>${NAMES[p]}</small></h2><i class="sw" style="background:${col(p)}"></i></div>`+
    (open.length?`<ul class="vows">${open.map(d=>`<li><b>${d.by===G.me?'You promised':NAMES[d.by]+' promised'}</b> ${vow(d)}, ${flag(d)}.</li>`).join('')}</ul>`:'')+
    `<div class="post">${l.map(m=>{let h='';if(m.t!==when){when=m.t;h=hist[m.t]?`<h4>${D.label(hist[m.t].st)}</h4>`:''}
      const ds=(m.deals||[]).map(i=>T.deals.find(d=>d.id===i)).filter(d=>d&&d.state!=='open');
      return h+`<div class="${m.me?'mine':'theirs'}">${esc(m.x)}${ds.map(d=>`<small class="${d.state}">${d.by===G.me?'You promised':NAMES[d.by]+' promised'} ${vow(d)}: ${flag(d)}</small>`).join('')}</div>`}).join('')}`+
    (wait[p]?'<p class="hint" role="status">Writing back. This can take a minute.</p>':last&&last.me?(last.t===G.log.length&&ok?`<p class="hint">${esc(notice||'No reply came.')} <button class="alt" id="again">Ask again</button></p>`:last.t<G.log.length?'<p class="hint">The turn ended before a reply came.</p>':''):notice?`<p class="bad">${esc(notice)}</p>`:'')+
    `${!l.length?'<p class="hint">Nothing has passed between you yet. Write first, and be specific: name places and say what you offer.</p>':''}</div>`;
  $('shut').onclick=()=>{chat=null;notice='';draw()};if($('again'))$('again').onclick=()=>answer(p);
  // The box being typed in is never rebuilt.
  if(F.dataset.chat!==p){F.dataset.chat=p;F.innerHTML=`<div class="write"><div class="chips" id="starts"></div><div class="line"><textarea id="letter" rows="2" maxlength="900" aria-label="Your letter to ${NAMES[p]}" placeholder="Write to ${NAMES[p]}"></textarea><button class="go" id="mail">Send</button></div></div>`;
    const x=$('letter');x.value=compose[p]||'';x.oninput=()=>{compose[p]=x.value;$('mail').disabled=!x.value.trim()||!!wait[chat]};
    $('mail').onclick=()=>{const s=x.value.trim();if(!s||wait[p]||!canWrite()||!sampler)return;G.talk.on=true;TK.post(G.talk,p,{t:G.log.length,me:true,x:s});x.value=compose[p]='';save();answer(p)};
    $('starts').innerHTML=START.map((s,i)=>`<button data-s="${i}">${s}</button>`).join('');$('starts').querySelectorAll('button').forEach(b=>b.onclick=()=>{x.value=compose[p]=START[b.dataset.s];x.oninput();x.focus()})}
  const x=$('letter');x.disabled=!ok;x.placeholder=ok?`Write to ${NAMES[p]}`:!TK.alive(L,p)?NAMES[p]+' is out of the game':!sampler?'Letters are not available here':'Letters go out when orders are next open';
  $('mail').disabled=!ok||!!wait[p]||!x.value.trim();$('starts').hidden=!ok||l.some(m=>m.me);
  B.scrollTop=B.scrollHeight;
}
(async()=>{try{const c=window.claude;sampler=c&&c.use?await c.use('sample'):null}catch(e){sampler=null}sampler=sampler||null;if(G&&tab==='letters')draw();const q=$('lettersrow');if(q&&!sampler)q.hidden=true;if(sampler)mailFirst()})();
// A game begun before Claude was ready still gets its first letters.
function mailFirst(){if(G&&G.fresh){delete G.fresh;mailman()}}

/* ---------- playing a phase ---------- */
const needsMe=s=>!s.over&&(s.phase==='M'?true:s.phase==='R'?s.out.some(u=>u.p===G.me&&u.opts.length):D.buildCount(s,G.me)!==0);
function advance(mine){
  const st=live(),T=G.talk,t=G.log.length,all=BOTS.plan(st,mind,{level:G.level,human:G.me,deals:TK.open(T)});all[G.me]=mine;
  const o=POWERS.flatMap(p=>all[p]||[]),r=D.step(st,o);
  mind=BOTS.feel(mind,st,r.report,r.state);hist[hist.length-1].report=r.report;if(st.phase==='M')TK.settle(T,mind,G.me,st,o,t);hist.push({st:r.state});G.log.push(o);note();
}
function send(){
  if(busy)return;busy=true;hush();chat=null;sel=tmp=null;$('toast').classList.remove('on');draw();
  setTimeout(()=>{
    const first=hist.length-1,st=live();
    try{advance(st.phase==='M'?st.units.filter(u=>u.p===G.me).map(u=>draft[u.l]||u.l+' H'):Object.values(draft));
      while(!live().over&&!out(live())&&!needsMe(live()))advance([])}
    finally{busy=false}
    draft={};G.shown=first;view=first;tab='orders';save();draw();mailman();
  },60);
}

/* ---------- dialogs ---------- */
const dlg=$('dlg');
function closeDlg(){if(dlg.open)dlg.close()}
function openDlg(h){dlg.tabIndex=-1;dlg.innerHTML=h;if(!dlg.open)dlg.showModal();dlg.focus();dlg.scrollTop=0}
dlg.addEventListener('cancel',e=>{if(!G)e.preventDefault()});
const BLURB={AUS:'Centre of everything',ENG:'Rules the waves',FRA:'Safe and flexible',GER:'Strong, but surrounded',ITA:'Patient opportunist',RUS:'Four units, long borders',TUR:'A corner fortress'};
let pickP='FRA',pickL='normal',pickT=true;
function setup(){
  const go=()=>{openDlg(`<h2>Europe, 1901</h2><p>Seven great powers, no dice. Everyone moves at once. Hold 18 of the 34 supply centres and Europe is yours.</p><h3>Your power</h3><div class="pick">${POWERS.map(p=>`<button data-p="${p}" aria-pressed="${p===pickP}"><i style="background:${col(p)}"></i><span><b>${NAMES[p]}</b><small>${BLURB[p]}</small></span></button>`).join('')}</div><h3>Opponents</h3><div class="modes">${[['easy','Gentle'],['normal','Capable'],['hard','Ruthless']].map(l=>`<button data-l="${l[0]}" aria-pressed="${l[0]===pickL}">${l[1]}</button>`).join('')}</div><div id="lettersrow"${sampler===null?' hidden':''}><h3>Letters</h3><div class="modes">${[[1,'They write to you'],[0,'No letters']].map(l=>`<button data-t="${l[0]}" aria-pressed="${!!l[0]===pickT}">${l[1]}</button>`).join('')}</div><p class="hint">Claude writes for the other powers, using your own Claude allowance: one request each turn, and one for every letter you send.</p></div><div class="end"><button class="go" id="begin">Play as ${NAMES[pickP]}</button>${G?'<button class="alt" id="no">Cancel</button>':'<button class="alt" id="how">How to play</button>'}</div>`);
    dlg.querySelectorAll('[data-p]').forEach(b=>b.onclick=()=>{pickP=b.dataset.p;go()});dlg.querySelectorAll('[data-l]').forEach(b=>b.onclick=()=>{pickL=b.dataset.l;go()});dlg.querySelectorAll('[data-t]').forEach(b=>b.onclick=()=>{pickT=b.dataset.t==='1';go()});
    if($('no'))$('no').onclick=closeDlg;if($('how'))$('how').onclick=()=>help(setup);
    $('begin').onclick=()=>{hush();chat=null;notice='';for(const k in compose)delete compose[k];G={v:1,id:Math.random().toString(36).slice(2),me:pickP,level:pickL,mind:BOTS.newMind(),log:[],at:0,talk:TK.fresh()};G.talk.on=pickT&&sampler!==null;draft={};sel=tmp=null;view=null;tab='orders';busy=false;rebuild();note();save();closeDlg();home();draw();if(sampler)mailman();else if(G.talk.on)G.fresh=1}};
  go();
}
function ask(t,p,yes,f){openDlg(`<h2>${t}</h2><p>${p}</p><div class="end"><button class="go" id="yes">${yes}</button><button class="alt" id="no">Cancel</button></div>`);$('yes').onclick=()=>{closeDlg();f()};$('no').onclick=closeDlg}
function help(back){openDlg(`<h2>How to play</h2>
<p>Each year has a spring and an autumn turn. You give every unit an order, the other powers do the same in secret, and all orders happen together.</p>
<h3>Orders</h3><ul><li><b>Move</b> to a neighbouring place. Armies walk, fleets keep to seas and coasts.</li><li><b>Support</b> another unit's move, or help it hold. Each support adds one to its strength.</li><li><b>Convoy</b> an army across the water with fleets at sea. Pick a far coast for the army and your fleets are ordered for you.</li><li><b>Hold</b> stays put. Units without an order hold.</li></ul>
<h3>Conflict</h3><p>Every unit has a strength of one. The stronger side wins, and a tie means nobody moves, even between two of your own units. Attacking a supporting unit cuts its support. A beaten unit must retreat or disband.</p>
<h3>Supply centres</h3><p>Places with a gold star are supply centres. Only these change colour. After autumn you own the ones you occupy, and you keep them until someone else occupies them in autumn. In winter you build or disband until your units match your centres. New units appear only in your own free home centres.</p>
${ALONE?'':`<h3>Letters</h3><p>Write to any power before you send your orders. Name places and say what you offer. Clear promises are written down, and the report tells you when one is broken. Ministers remember whether you kept yours, and some of them lie.</p>`}
<h3>The map</h3><p>Drag to move, pinch or scroll to zoom, tap a place for its name. The arrows at the top look back through earlier turns.</p>${ALONE?'<p>Your game is saved in this browser, on this device. Clearing the browser’s data removes it.</p>':''}
<div class="end"><button class="go" id="no">${back?'Back':'Return to the game'}</button></div>`);$('no').onclick=()=>back?back():closeDlg()}
$('menu').onclick=()=>{openDlg(`<h2>Seven Powers</h2><div class="list"><button id="m-help">How to play</button><button id="m-new">New game</button></div><claude-share></claude-share><div class="end"><button class="go" id="no">Return to the game</button></div>`);$('no').onclick=()=>G?closeDlg():setup();$('m-help').onclick=()=>help(G?null:setup);$('m-new').onclick=setup};
let tt;function toast(s){const t=$('toast');t.textContent=s;t.classList.add('on');clearTimeout(tt);tt=setTimeout(()=>t.classList.remove('on'),3200)}

/* ---------- gestures ---------- */
const pts=new Map();let start=null,pinch=null;
const loc=e=>{const r=svg.getBoundingClientRect();return[e.clientX-r.left,e.clientY-r.top]};
svg.addEventListener('pointerdown',e=>{try{svg.setPointerCapture(e.pointerId)}catch(x){}pts.set(e.pointerId,loc(e));
  if(pts.size===1)start={p:loc(e),x:X,y:Y,t:Date.now(),tap:true,cx:e.clientX,cy:e.clientY};
  if(pts.size===2){const[a,b]=[...pts.values()];pinch={d:Math.hypot(a[0]-b[0],a[1]-b[1]),z:Z};if(start)start.tap=false}});
svg.addEventListener('pointermove',e=>{if(!pts.has(e.pointerId))return;const was=pts.get(e.pointerId),p=loc(e);pts.set(e.pointerId,p);
  if(pts.size===2&&pinch){const[a,b]=[...pts.values()];X+=(p[0]-was[0])/2;Y+=(p[1]-was[1])/2;zoomAt(pinch.z*Math.hypot(a[0]-b[0],a[1]-b[1])/pinch.d,(a[0]+b[0])/2,(a[1]+b[1])/2)}
  else if(start&&pts.size===1){const dx=p[0]-start.p[0],dy=p[1]-start.p[1];if(start.tap&&Math.hypot(dx,dy)<8)return;start.tap=false;svg.classList.add('drag');X=start.x+dx;Y=start.y+dy;cam()}});
function up(e){if(!pts.has(e.pointerId))return;pts.delete(e.pointerId);svg.classList.remove('drag');
  if(pts.size===1){const p=[...pts.values()][0];start={p,x:X,y:Y,t:0,tap:false};pinch=null;return}
  if(e.type==='pointerup'&&start&&start.tap&&G){const el=document.elementFromPoint(start.cx,start.cy),q=el&&el.closest&&el.closest('[data-p]');tapProv(q&&svg.contains(q)?q.dataset.p:null,...start.p)}
  start=pinch=null}
svg.addEventListener('pointerup',up);svg.addEventListener('pointercancel',up);
svg.addEventListener('wheel',e=>{e.preventDefault();const p=loc(e);zoomAt(Z*Math.exp(-e.deltaY*(e.ctrlKey?.01:.0016)),...p)},{passive:false});
const mid2=()=>[svg.clientWidth/2,svg.clientHeight/2];
$('zin').onclick=()=>zoomAt(Z*1.4,...mid2());$('zout').onclick=()=>zoomAt(Z/1.4,...mid2());$('zfit').onclick=()=>{limits();Z=fitZ;cam()};
$('back').onclick=()=>{if(busy)return;view=view===null?hist.length-2:view-1;sel=tmp=null;draw()};
$('fwd').onclick=()=>{if(view===null)return;if(view>=hist.length-2)goLive();else{view++;draw()}};
$('tab-orders').onclick=()=>{chat=null;tab='orders';draw()};$('tab-letters').onclick=()=>{if(tab==='letters')chat=null;tab='letters';draw()};$('tab-powers').onclick=()=>{tab='powers';draw()};
addEventListener('keydown',e=>{if(dlg.open||e.metaKey||e.ctrlKey)return;if(e.key==='Escape'&&sel){sel=tmp=null;draw()}if(e.key==='+'||e.key==='=')$('zin').click();if(e.key==='-')$('zout').click();if(e.key==='0')$('zfit').click()});
let sized=false;const ro=new ResizeObserver(()=>{limits();if(!sized){sized=true;home()}else{if(Z<fitZ)Z=fitZ;cam()}});ro.observe(svg);
if(document.fonts)document.fonts.ready.then(()=>labels());

/* ---------- start ---------- */
rebuildEmpty();
function rebuildEmpty(){hist=[{st:D.newGame()}]}
function boot(s){
  let g=null;try{g=thaw(JSON.parse(localStorage.getItem(KEY)))}catch(e){}
  if(!g&&s&&s.G)g=thaw(s.G);
  if(g){try{G=g;draft=g.draft||{};rebuild();if(s&&s.G&&s.G.id===G.id&&s.view!==undefined&&(s.view===null||s.view<hist.length-1))view=s.view;if(s&&s.G&&s.G.id===G.id){if(s.tab)tab=s.tab;if(s.chat)chat=s.chat;Object.assign(compose,s.compose)}}catch(e){G=null;draft={};rebuildEmpty()}}
  if(G){draw();if(sized)home()}else{draw();setup()}
}
const H=window.claude&&window.claude.hot;
if(H&&H.snapshot)H.snapshot(()=>({G:G&&JSON.parse(JSON.stringify({...G,draft})),view,tab,chat,compose}));
if(H&&H.ready)H.ready(d=>boot(d||{}));else boot(H&&H.data||{});
}
