// Computer players. Each power drafts several complete order sets from a map of what it
// wants, plays them out against what the others might do, and keeps the best.
//
// Conversation (talk.js) reaches the board in two ways. `mind.att[a][b]` is how power a feels
// about power b, from -1 (sworn enemy) to 1 (ally); it steers targets, fear and greed.
// `opt.deals` are promises in force: {by,to,kind,places,order,sincere}. A power that meant a
// promise pays a price in its own eyes for breaking it, so it keeps its word until the
// temptation is worth more than its loyalty. One that lied pays nothing.
var BOTS=(()=>{
const D=typeof DIP!=='undefined'?DIP:require('./rules.js');
const{POWERS,PROV,IDS,SCS,pv,isSea,isCoast,armyAdj,fleetAdj,fleetProvAdj}=D;
const LEVEL={easy:{k:3,m:2,rounds:1,noise:.55,slip:4},normal:{k:12,m:7,rounds:2,noise:.4,slip:1},hard:{k:26,m:12,rounds:3,noise:.35,slip:0}};
const FLEETS={AUS:.2,ENG:.68,FRA:.42,GER:.33,ITA:.5,RUS:.32,TUR:.42};
const LOYAL={AUS:.5,ENG:.5,FRA:.6,GER:.75,ITA:.2,RUS:.4,TUR:.6};
const next=t=>x=>t==='A'?[...armyAdj[x]]:fleetAdj[x];
const ALOC=IDS.filter(k=>!isSea(k)),FLOC=Object.keys(fleetAdj);

function newMind(rnd=Math.random){
  const att={};
  for(const a of POWERS){att[a]={};for(const b of POWERS)if(a!==b)att[a][b]=(rnd()-.5)*.5}
  // Austria has six neighbours and no friends: start its rivals a little gentler.
  for(const b of ['ITA','RUS','TUR','GER'])att[b].AUS=Math.min(.7,att[b].AUS+.45);
  return{att};
}
// What a phase did to feelings: being attacked or robbed sours them, time heals slowly.
function feel(mind,before,report,after){
  const att=JSON.parse(JSON.stringify(mind.att)),hit=(a,b,x)=>{if(a!==b&&att[a]&&att[a][b]!==undefined)att[a][b]=Math.max(-1,Math.min(1,att[a][b]-x))};
  for(const a in att)for(const b in att[a])att[a][b]*=.93;
  if(before.phase==='M'){
    const at={};for(const u of before.units)at[pv(u.l)]=u.p;
    for(const r of report){
      if(r.k==='M'){const t=pv(r.to);if(at[t]&&at[t]!==r.p)hit(at[t],r.p,.12);else if(before.owner[t]&&before.owner[t]!==r.p)hit(before.owner[t],r.p,.12)}
      if(r.k==='S'&&!r.void&&at[r.who]!==r.p)hit(at[r.who],r.p,-.2);
    }
  }
  for(const s of SCS){const a=before.owner[s],b=after.owner[s];if(a&&b&&a!==b)hit(a,b,.35)}
  return{...mind,att};
}

// How much each place is worth to a power, spreading outward from supply centres.
function wants(st,p,mind){
  const n={};for(const q of POWERS)n[q]=D.centres(st,q).length;
  const lead=Math.max(...POWERS.map(q=>n[q])),base={};
  const near={};for(const u of st.units)for(const s of D.steps(u)){const k=pv(s);(near[k]||(near[k]={}))[u.p]=((near[k]||{})[u.p]||0)+1}
  for(const s of SCS){
    const o=st.owner[s];
    if(o===p){let th=0;for(const q in near[s]||{})if(q!==p)th=Math.max(th,near[s][q]*(1-.6*mind.att[p][q]));const u=D.unitAt(st,s);if(u&&u.p!==p)th+=3;base[s]=3+3.2*th}
    else if(!o)base[s]=11;
    else{const big=n[o]===lead&&lead>8?1+.09*(lead-8):1;base[s]=(5+Math.max(0,6-n[o])*.8)*(1-.75*mind.att[p][o])*big+(D.HOME[p].includes(s)?5:0)}
  }
  const map=(locs,adj)=>{let cur={},sum={};for(const l of locs){cur[l]=base[pv(l)]||0;sum[l]=cur[l]*1}
    const w=[.42,.2,.1,.05,.025];for(const k of w){const nx={};for(const l of locs){let a=0;for(const m of adj(l))a+=cur[m]||0;nx[l]=a/3.4+(cur[l]||0)*.15}cur=nx;for(const l of locs)sum[l]+=k*cur[l]}
    return sum};
  return{A:map(ALOC,next('A')),F:map(FLOC,next('F')),near,n,lead};
}
const softPick=(list,t,rnd)=>{let top=-1e9;for(const x of list)top=Math.max(top,x.v);let s=0;const w=list.map(x=>{const e=Math.exp((x.v-top)/Math.max(.05,t*(1.5+Math.abs(top)*.25)));s+=e;return e});let r=rnd()*s;for(let i=0;i<list.length;i++){r-=w[i];if(r<=0)return list[i]}return list[list.length-1]};

// Did these orders go back on a promise? Orders are strings; only the promiser's units count.
function broke(d,st,orders){
  const mine=orders.map(D.parse).filter(o=>{const u=o&&D.unitAt(st,o.at);return u&&u.p===d.by});
  if(d.kind==='support'||d.kind==='move'){
    const w=D.parse(d.order),u=w&&D.unitAt(st,w.at);if(!u||u.p!==d.by)return false;
    return!mine.some(o=>o.at===w.at&&o.k===w.k&&(o.who||null)===(w.who||null)&&(o.to?pv(o.to):null)===(w.to?pv(w.to):null));
  }
  const bad=k=>{if(d.kind==='avoid')return d.places.includes(k);const u=D.unitAt(st,k);return u&&u.p===d.to||PROV[k].sc&&st.owner[k]===d.to};
  return mine.some(o=>o.k==='M'&&bad(pv(o.to))||d.kind==='peace'&&o.k==='S'&&o.to&&bad(o.to)&&D.unitAt(st,o.who)&&D.unitAt(st,o.who).p!==d.to);
}
const pledge=(st,d)=>{ // a promised order that can still be given
  const o=D.parse(d.order||''),u=o&&D.unitAt(st,o.at);if(!u||u.p!==d.by)return null;
  if(o.k==='M'){const l=D.steps(u).find(x=>x===o.to||pv(x)===pv(o.to));return l?{u,o:{k:'M',to:l}}:null}
  if(o.k==='S'&&D.unitAt(st,o.who)&&D.reaches(u,o.to||o.who))return{u,o:{k:'S',who:o.who,to:o.to,t:o.to||o.who}};
  return null;
};

function draft(st,p,w,mind,noise,rnd,deals=[]){
  const mine=st.units.filter(u=>u.p===p),fall=st.season==='F';
  const at={};for(const u of st.units)at[pv(u.l)]=u;
  const plan=new Map(),claim={},fixed=new Set(),shun={};
  for(const d of deals)if(d.by===p&&d.sincere){
    if(d.kind==='avoid')for(const k of d.places)shun[k]=3.5;
    if(d.kind==='peace'){for(const s of SCS)if(st.owner[s]===d.to)shun[s]=3.5;for(const u of st.units)if(u.p===d.to)shun[pv(u.l)]=3.5}
    if(d.order&&rnd()<.85){const g=pledge(st,d);if(g&&!fixed.has(g.u)&&!(g.o.k==='M'&&claim[pv(g.o.to)])){plan.set(g.u,g.o);fixed.add(g.u);claim[g.o.k==='M'?pv(g.o.to):pv(g.u.l)]=g.u}}
  }
  const todo=mine.slice().sort(()=>rnd()-.5);
  const val=(u,l)=>{const k=pv(l);let v=w[u.t][l]||0;const e=w.near[k]||{};
    let foe=0;for(const q in e)if(q!==p)foe+=e[q]*(1-.5*mind.att[p][q]);
    const sc=PROV[k].sc;
    if(sc&&st.owner[k]!==p)v+=(fall?7:3);
    if(at[k]&&at[k].p!==p)v-=2.5+1.2*foe;else v-=.35*foe;
    if(shun[k])v-=shun[k];
    if(k===pv(u.l)&&!(sc&&foe>0))v-=2.5;
    if(fall&&k===pv(u.l)&&sc&&st.owner[k]!==p)v+=6;
    return v};
  const own=new Set(mine.filter(u=>u.t==='F'&&isSea(u.l)).map(u=>u.l));
  for(const u of todo){
    if(plan.has(u))continue;
    const me=pv(u.l),list=[{l:u.l,v:val(u,u.l)}];
    for(const l of D.steps(u)){const k=pv(l);if(claim[k])continue;if(at[k]&&at[k].p===p&&!(plan.has(at[k])&&plan.get(at[k]).k==='M')&&rnd()<.7)continue;list.push({l,v:val(u,l)})}
    if(u.t==='A'&&own.size&&isCoast(u.l)){
      const free=new Set([...own].filter(l=>!plan.has(at[l])));
      for(const l of D.convoyReach(st,me,free))if(!claim[l]&&!armyAdj[me].has(l)&&!(at[l]&&at[l].p===p))list.push({l,v:val(u,l)-1.5,cv:free});
    }
    const c=softPick(list.filter(x=>!claim[pv(x.l)]||x.l===u.l),noise,rnd);
    if(!c)continue;
    if(c.l===u.l){plan.set(u,{k:'H'});claim[me]=u;continue}
    if(c.cv){
      // shortest chain of own fleets
      const prev={},q=[];let end=null;for(const s of c.cv)if(fleetProvAdj[s].has(me)){prev[s]=null;q.push(s)}
      while(q.length){const s=q.shift();if(fleetProvAdj[s].has(pv(c.l))){end=s;break}for(const x of c.cv)if(prev[x]===undefined&&fleetProvAdj[s].has(x)){prev[x]=s;q.push(x)}}
      if(!end)continue;
      for(let s=end;s;s=prev[s]){plan.set(at[s],{k:'C',who:me,to:pv(c.l)});claim[s]=at[s]}
    }
    plan.set(u,{k:'M',to:c.l});claim[pv(c.l)]=u;
  }
  // Units with little to do lend support where it is most needed.
  const need=k=>{let f=0;const e=w.near[k]||{};for(const q in e)if(q!==p)f+=e[q];if(at[k]&&at[k].p!==p)f+=1;return f};
  for(const u of todo){
    const o=plan.get(u);if(o&&o.k==='C'||fixed.has(u))continue;
    const gain=o&&o.k==='M'?val(u,o.to)-val(u,u.l):0;
    let best=null;
    for(const v of mine){
      if(v===u)continue;const x=plan.get(v);if(!x||x.k==='C'&&!isSea(v.l))continue;
      const t=x.k==='M'?pv(x.to):pv(v.l);if(t===pv(u.l)||!D.reaches(u,t))continue;
      const had=[...plan.values()].filter(y=>y.k==='S'&&y.t===t).length,nd=need(t)-had;if(nd<=0)continue;
      const s=(w[v.t][x.k==='M'?x.to:v.l]||0)*.35+(PROV[t].sc?4:0)+(x.k==='M'?2:0)+Math.min(nd,2)+rnd()*3;
      if(!best||s>best.s)best={s,who:pv(v.l),to:x.k==='M'?t:null,t};
    }
    const loose=!o||o.k==='H'||gain<2.5+rnd()*5;
    if(best&&loose&&!(o&&o.k==='M'&&[...plan.values()].some(y=>y.k==='S'&&y.who===pv(u.l))))plan.set(u,{k:'S',...best});
  }
  // A move into a place one of our own units ended up holding is pointless.
  for(const u of mine){const o=plan.get(u);if(o&&o.k==='M'&&!fixed.has(u)){const v=at[pv(o.to)];if(v&&v.p===p){const x=plan.get(v);if(!x||x.k!=='M')plan.set(u,D.reaches(u,pv(v.l))?{k:'S',who:pv(v.l),to:null}:{k:'H'})}}}
  return mine.map(u=>write(u,plan.get(u)||{k:'H'}));
}
const write=(u,o)=>o.k==='M'?u.l+'-'+o.to:o.k==='S'?pv(u.l)+' S '+o.who+(o.to?'-'+o.to:''):o.k==='C'?u.l+' C '+o.who+'-'+o.to:u.l+' H';

// Score a position for one power.
function judge(st,r,p,w,mind){
  const fall=st.season==='F',own={...st.owner},at={};let s=0;
  for(const u of r.units){at[pv(u.l)]=u;if(fall&&PROV[pv(u.l)].sc)own[pv(u.l)]=u.p}
  for(const u of r.units)if(u.p===p)s+=(w[u.t][u.l]||0)*.16;
  for(const k of SCS){
    const o=own[k],b=st.owner[k],u=at[k];
    if(o===p)s+=10;else if(o)s-=1.1*(1-mind.att[p][o])*(w.n[o]>8?1.6:1);
    if(b===p&&o!==p)s-=4;
    if(!fall&&u){if(u.p===p&&o!==p)s+=4.5*(o?1-.5*mind.att[p][o]:1);if(u.p!==p&&o===p)s-=6}
  }
  for(const u of r.out){if(u.p===p)s-=u.opts.length?3:7;else s+=(u.opts.length?1.2:2.5)*(1-mind.att[p][u.p])}
  // open doors: own centres that more enemies than friends can reach next turn
  const reach={};for(const u of r.units)for(const l of D.steps(u)){const k=pv(l);if(own[k]===p){const c=reach[k]||(reach[k]=[0,0]);u.p===p?c[0]++:c[1]+=1-.7*Math.max(0,mind.att[p][u.p])}}
  for(const k in reach){const c=reach[k],g=(at[k]&&at[k].p===p?1:0)+c[0];if(c[1]>g)s-=(fall?1.2:3)*Math.min(2,c[1]-g)}
  return s;
}

function plan(st,mind,opt={}){
  const L=LEVEL[opt.level]||LEVEL.normal,rnd=opt.rnd||Math.random,out={};
  const deals=opt.deals||[],you=opt.human;
  const live=POWERS.filter(p=>st.units.some(u=>u.p===p)||D.centres(st,p).length);
  const W={};for(const p of live)W[p]=wants(st,p,mind);
  if(st.phase==='M'){
    const C={};
    for(const p of live){const L2=opt.levelOf?LEVEL[opt.levelOf(p)]:L;const seen=new Set(),l=[];for(let i=0;i<L2.k*2&&l.length<L2.k;i++){const o=draft(st,p,W[p],mind,L2.noise*(.4+1.4*i/L2.k),rnd,p===you?[]:deals),k=o.join();if(!seen.has(k)){seen.add(k);l.push({o,v:0,w:1})}}C[p]=l;C[p].L=L2}
    // What the player has told each power they will do, believed as far as that power trusts them.
    const told={};
    if(you&&W[you])for(const p of live)if(p!==you){const d=deals.filter(d=>d.by===you&&d.to===p).map(d=>({...d,sincere:true}));if(d.length)told[p]=[0,1,2,3].map(()=>draft(st,you,W[you],mind,.4,rnd,d))}
    const R=Math.max(...live.map(p=>C[p].L.rounds));
    for(let r=0;r<R;r++){
      const nv={};
      for(const p of live){
        if(!st.units.some(u=>u.p===p))continue;const L2=C[p].L;if(r>=L2.rounds)continue;
        const worlds=[];for(let m=0;m<L2.m;m++){let a=[];for(const q of live)if(q!==p){if(q===you&&told[p]&&rnd()<.55+.4*mind.att[p][you]){a=a.concat(told[p][Math.floor(rnd()*4)]);continue}const l=C[q];let s=0;for(const c of l)s+=c.w;let x=rnd()*s,c=l[0];for(c of l){x-=c.w;if(x<=0)break}a=a.concat(c.o)}worlds.push(a)}
        const mine=deals.filter(d=>d.by===p);
        const word=C[p].map(c=>{let v=0;for(const d of mine){const b=broke(d,st,c.o);if(b)v+=d.sincere?-(1.5+7*LOYAL[p]):2}return v});
        nv[p]=C[p].map((c,i)=>{let v=word[i]*worlds.length;for(const a of worlds)v+=judge(st,D.adjudicate(st,a.concat(c.o)),p,W[p],mind);return v/worlds.length});
      }
      for(const p in nv){const top=Math.max(...nv[p]);C[p].forEach((c,i)=>{c.v=c.v*.4+nv[p][i]*.6;c.w=Math.exp((nv[p][i]-top)/2.2)+.02})}
    }
    for(const p of live){const s=C[p].L.slip;let b=C[p][0],bv=-1e9;for(const c of C[p]){const v=c.v+(rnd()-.5)*2*s;if(v>bv){bv=v;b=c}}out[p]=b.o}
  }else if(st.phase==='R'){
    for(const p of live){const taken=new Set();out[p]=st.out.filter(u=>u.p===p).map(u=>{
      const l=u.opts.filter(x=>!taken.has(pv(x))).map(x=>({x,v:(W[p][u.t][x]||0)+(PROV[pv(x)].sc?st.season==='F'?(st.owner[pv(x)]===p?4:14):5:0)+rnd()*2})).sort((a,b)=>b.v-a.v)[0];
      if(!l)return u.l+' x';taken.add(pv(l.x));return u.l+'>'+l.x})}
  }else{
    for(const p of live){
      let d=D.buildCount(st,p);const o=[];
      if(d>0){
        let f=st.units.filter(u=>u.p===p&&u.t==='F').length,n=st.units.filter(u=>u.p===p).length;const free=D.sites(st,p);
        while(d-->0&&free.length){const l=[];for(const h of free)for(const t of['A','F'])for(const x of D.buildLocs(h,t)){const goal=FLEETS[p]*(n+1);l.push({h,t,x,v:(W[p][t][x]||0)*.5+(t==='F'?(goal-f)*4:(f+1-goal)*4)+rnd()*2})}
          l.sort((a,b)=>b.v-a.v);const c=l[0];o.push('+'+c.t+' '+c.x);free.splice(free.indexOf(c.h),1);n++;if(c.t==='F')f++}
      }else if(d<0)for(const u of st.units.filter(u=>u.p===p).map(u=>({u,v:(W[p][u.t][u.l]||0)+(st.owner[pv(u.l)]===p?3:0)+rnd()})).sort((a,b)=>a.v-b.v).slice(0,-d))o.push(u.u.l+' x');
      out[p]=o;
    }
  }
  return out;
}
return{LEVEL,LOYAL,newMind,feel,plan,wants,draft,broke};
})();
if(typeof module!=='undefined')module.exports=BOTS;
