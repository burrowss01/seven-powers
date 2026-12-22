// Seven Powers rules engine: legal orders, adjudication, retreats, builds.
// Pure functions over plain JSON, so a turn can be replayed, tested or simulated.
//
// state  {year, season:'S'|'F', phase:'M'|'R'|'A', units:[{p,t,l}], owner:{prov:power},
//         out:[{p,t,l,by,opts}], winner, over}
//         p power, t 'A'|'F', l location ('SPA/nc' for a split coast)
// orders are short strings, one per unit:
//   'PAR H'  'PAR-BUR'  'LON-NWY ^' (by convoy)  'PAR S BUR'  'PAR S MAR-BUR'  'NTH C LON-NWY'
//   retreat 'PAR>GAS'  disband 'PAR x'   build '+A PAR' '+F STP/nc'   removal 'PAR x'
var DIP=(()=>{
const M=typeof MAP!=='undefined'?MAP:require('./map.js');
const POWERS=['AUS','ENG','FRA','GER','ITA','RUS','TUR'];
const NAMES={AUS:'Austria',ENG:'England',FRA:'France',GER:'Germany',ITA:'Italy',RUS:'Russia',TUR:'Turkey'};
const HOME={AUS:['VIE','BUD','TRI'],ENG:['LON','EDI','LVP'],FRA:['PAR','BRE','MAR'],GER:['BER','MUN','KIE'],ITA:['ROM','VEN','NAP'],RUS:['MOS','WAR','SEV','STP'],TUR:['CON','ANK','SMY']};
const START={AUS:'A VIE,A BUD,F TRI',ENG:'F LON,F EDI,A LVP',FRA:'A PAR,F BRE,A MAR',GER:'A BER,A MUN,F KIE',ITA:'A ROM,A VEN,F NAP',RUS:'A MOS,A WAR,F SEV,F STP/sc',TUR:'A CON,F ANK,A SMY'};
const SPLIT={STP:['nc','sc'],SPA:['nc','sc'],BUL:['ec','sc']};
const PROV=M.prov,IDS=Object.keys(PROV),SCS=IDS.filter(k=>PROV[k].sc),WIN=18;
const pv=l=>l.slice(0,3),isSea=l=>PROV[pv(l)].t==='sea',isCoast=l=>PROV[pv(l)].t==='coast';
const armyAdj={},fleetAdj=M.fleet,fleetProvAdj={};
for(const k of IDS)armyAdj[k]=new Set(M.army[k]||[]);
for(const l in fleetAdj)fleetProvAdj[l]=new Set(fleetAdj[l].map(pv));
const steps=u=>u.t==='A'?[...armyAdj[u.l]]:fleetAdj[u.l]||[];
const reaches=(u,prov)=>u.t==='A'?armyAdj[u.l].has(prov):!!fleetProvAdj[u.l]&&fleetProvAdj[u.l].has(prov);

function newGame(){
  const units=[],owner={};
  for(const p of POWERS){for(const s of START[p].split(','))units.push({p,t:s[0],l:s.slice(2)});for(const h of HOME[p])owner[h]=p}
  return{year:1901,season:'S',phase:'M',units,owner,out:[],winner:null,over:false};
}
const unitAt=(st,prov)=>st.units.find(u=>pv(u.l)===prov);
const centres=(st,p)=>SCS.filter(s=>st.owner[s]===p);

// Every place an army could be carried to by the fleets now at sea, whoever owns them.
function convoyReach(st,from,fleets){
  const at=fleets||new Set(st.units.filter(u=>u.t==='F'&&isSea(u.l)).map(u=>u.l));
  const seen=new Set(),q=[],res=new Set();
  if(!isCoast(from))return res;
  for(const s of at)if(fleetProvAdj[s].has(from)){seen.add(s);q.push(s)}
  while(q.length){const s=q.pop();for(const n of fleetProvAdj[s]){if(isSea(n)){if(at.has(n)&&!seen.has(n)){seen.add(n);q.push(n)}}else if(n!==from)res.add(n)}}
  return res;
}

function parse(s){
  let m;
  if(m=/^([A-Z]{3}(?:\/\w\w)?) H$/.exec(s))return{k:'H',at:pv(m[1])};
  if(m=/^([A-Z]{3})(?:\/\w\w)?-([A-Z]{3}(?:\/\w\w)?)( \^)?$/.exec(s))return{k:'M',at:m[1],to:m[2],via:!!m[3]};
  if(m=/^([A-Z]{3})(?:\/\w\w)? S ([A-Z]{3})(?:\/\w\w)?(?:-([A-Z]{3})(?:\/\w\w)?)?$/.exec(s))return{k:'S',at:m[1],who:m[2],to:m[3]||null};
  if(m=/^([A-Z]{3}) C ([A-Z]{3})-([A-Z]{3})$/.exec(s))return{k:'C',at:m[1],who:m[2],to:m[3]};
  if(m=/^([A-Z]{3})(?:\/\w\w)?>([A-Z]{3}(?:\/\w\w)?)$/.exec(s))return{k:'R',at:m[1],to:m[2]};
  if(m=/^([A-Z]{3})(?:\/\w\w)? x$/.exec(s))return{k:'X',at:m[1]};
  if(m=/^\+([AF]) ([A-Z]{3}(?:\/\w\w)?)$/.exec(s))return{k:'B',t:m[1],to:m[2],at:pv(m[2])};
  return null;
}

// Turn order strings into checked orders. Anything illegal becomes a hold, as the rules say.
function readOrders(st,strs){
  const units=st.units,by={};
  units.forEach((u,i)=>by[pv(u.l)]=i);
  const ord=units.map(()=>({k:'H'}));
  for(const s of strs){
    const o=parse(s);if(!o)continue;const i=by[o.at];if(i===undefined)continue;const u=units[i];
    if(o.k==='M'){
      let to=o.to;const tp=pv(to);
      if(tp===pv(u.l)||!PROV[tp])continue;
      if(u.t==='F'){
        const c=fleetAdj[u.l].filter(x=>pv(x)===tp);
        if(!c.length)continue;
        if(!c.includes(to)){if(c.length>1)continue;to=c[0]}
        ord[i]={k:'M',to:tp,toL:to,cv:false};
      }else{
        if(isSea(tp))continue;
        const land=armyAdj[u.l].has(tp);
        let cv=!land||o.via;
        if(!land&&!(isCoast(u.l)&&isCoast(tp)))continue;
        ord[i]={k:'M',to:tp,toL:tp,cv,land};
      }
    }else if(o.k==='S'){
      const j=by[o.who];if(j===undefined||j===i)continue;
      const t=o.to||o.who;if(!reaches(u,t)||t===pv(u.l))continue;
      ord[i]={k:'S',who:j,to:o.to};
    }else if(o.k==='C'){
      const j=by[o.who];if(j===undefined||u.t!=='F'||!isSea(u.l)||units[j].t!=='A')continue;
      ord[i]={k:'C',who:j,to:o.to};
    }
  }
  return{ord,by};
}

// Movement phase, after Lucas Kruijswijk's recursive method: guess, follow dependencies,
// then settle rings of movement (all succeed) and convoy paradoxes (the convoy fails).
function adjudicate(st,strs){
  const units=st.units,n=units.length,{ord,by}=readOrders(st,strs);
  const into={},supH=units.map(()=>[]),supM=units.map(()=>[]),cvBy=units.map(()=>[]);
  for(let i=0;i<n;i++)if(ord[i].k==='C'){const o=ord[i],t=ord[o.who];if(t.k==='M'&&t.to===o.to)cvBy[o.who].push(i)}
  // An army told to go by sea between neighbours walks if no fleet chain was ordered for it.
  const chain=(i,ok)=>{const f=cvBy[i],src=pv(units[i].l),dst=ord[i].to,seen=new Set(),q=[];
    for(const c of f)if(ok(c)&&fleetProvAdj[units[c].l].has(src)){seen.add(c);q.push(c)}
    while(q.length){const c=q.pop(),a=fleetProvAdj[units[c].l];if(a.has(dst))return true;for(const d of f)if(!seen.has(d)&&a.has(units[d].l)&&ok(d)){seen.add(d);q.push(d)}}
    return false};
  for(let i=0;i<n;i++){const o=ord[i];if(o.k==='M'&&o.cv&&!chain(i,()=>true)){if(o.land)o.cv=false;else o.lost=true}}
  for(let i=0;i<n;i++){const o=ord[i];
    if(o.k==='M')(into[o.to]||(into[o.to]=[])).push(i);
    if(o.k==='S'){const t=ord[o.who];if(o.to){if(t.k==='M'&&t.to===o.to)supM[o.who].push(i);else o.void=true}else{if(t.k!=='M')supH[o.who].push(i);else o.void=true}}}
  const res=new Array(n).fill(false),state=new Uint8Array(n),open=new Uint8Array(n),dep=[];
  const h2h=i=>{const j=by[ord[i].to];return j!==undefined&&ord[j].k==='M'&&ord[j].to===pv(units[i].l)&&!ord[i].cv&&!ord[j].cv?j:-1};
  const path=i=>!ord[i].cv||(!ord[i].lost&&chain(i,c=>resolve(c)));
  const count=a=>{let c=0;for(const s of a)if(resolve(s))c++;return c};
  function attack(i){
    if(!path(i))return 0;
    const j=by[ord[i].to];
    if(j===undefined||(h2h(i)<0&&ord[j].k==='M'&&resolve(j)))return 1+count(supM[i]);
    if(units[j].p===units[i].p)return 0;
    return 1+count(supM[i].filter(s=>units[s].p!==units[j].p));
  }
  function hold(prov){const j=by[prov];if(j===undefined)return 0;if(ord[j].k==='M')return resolve(j)?0:1;return 1+count(supH[j])}
  function prevent(i){if(!path(i))return 0;const j=h2h(i);if(j>=0&&resolve(j))return 0;return 1+count(supM[i])}
  function judge(i){
    const o=ord[i],me=pv(units[i].l),inc=into[me]||[];
    if(o.k==='M'){
      const a=attack(i);if(!a)return false;
      const j=h2h(i);
      if(a<=(j>=0?1+count(supM[j]):hold(o.to)))return false;
      for(const k of into[o.to])if(k!==i&&a<=prevent(k))return false;
      return true;
    }
    if(o.k==='S'){
      const tgt=o.to||pv(units[o.who].l);
      for(const k of inc){
        if(units[k].p===units[i].p)continue;
        if(pv(units[k].l)===tgt?resolve(k):path(k))return false;
      }
      return true;
    }
    for(const k of inc)if(resolve(k))return false;
    return true;
  }
  function resolve(i){
    if(state[i]===2)return res[i];
    if(state[i]===1){dep.push(i);return res[i]}
    const old=dep.length;
    open[i]=1;const r=settle(i,old);open[i]=0;return r;
  }
  function settle(i,old){
    res[i]=false;state[i]=1;
    const first=judge(i);
    if(dep.length===old){if(state[i]!==2){res[i]=first;state[i]=2}return res[i]}
    if(dep.slice(old).some(k=>k!==i&&open[k])){dep.push(i);res[i]=first;return first}
    while(dep.length>old)state[dep.pop()]=0;
    res[i]=true;state[i]=1;
    const second=judge(i);
    if(first===second){while(dep.length>old)state[dep.pop()]=0;res[i]=first;state[i]=2;return first}
    const ring=dep.splice(old),cv=ring.some(k=>ord[k].k==='C');
    for(const k of ring){if(cv?ord[k].k==='C':ord[k].k==='M'){state[k]=2;res[k]=!cv}else state[k]=0}
    if(state[i]!==2)state[i]=0;
    open[i]=0;return resolve(i);
  }
  for(let i=0;i<n;i++)resolve(i);
  if(adjudicate.check){adjudicate.bad=0;for(let i=0;i<n;i++)if(ord[i].k!=='H'&&judge(i)!==res[i])adjudicate.bad++}
  // Read the outcome.
  const stay=[],out=[],report=[],after={},beaten={};
  for(let i=0;i<n;i++)if(ord[i].k==='M'&&res[i])after[ord[i].to]=i;
  for(let i=0;i<n;i++){const me=pv(units[i].l);if(!(ord[i].k==='M'&&res[i])){if(after[me]===undefined)after[me]=i;else beaten[i]=after[me]}}
  const stand=new Set();
  for(let i=0;i<n;i++)if(ord[i].k==='M'&&!res[i]&&after[ord[i].to]===undefined&&prevent(i)>0)stand.add(ord[i].to);
  for(let i=0;i<n;i++){
    const u=units[i],o=ord[i],r={p:u.p,t:u.t,l:u.l,k:o.k,ok:o.k==='H'||(res[i]&&!o.void)};
    if(o.k==='M'){r.to=o.toL;r.cv=o.cv}
    if(o.k==='S'||o.k==='C'){r.who=pv(units[o.who].l);r.wt=units[o.who].t;r.to=o.to;r.void=!!o.void||(o.k==='C'&&!cvBy[o.who].includes(i))}
    if(r.void)r.ok=false;
    if(o.k==='M'&&res[i])stay.push({p:u.p,t:u.t,l:o.toL});
    else if(i in beaten){
      r.beaten=true;if(o.k!=='M')r.ok=false;
      const a=beaten[i],src=ord[a].cv?null:pv(units[a].l);
      out.push({p:u.p,t:u.t,l:u.l,by:pv(units[a].l),opts:steps(u).filter(d=>{const q=pv(d);return after[q]===undefined&&q!==src&&!stand.has(q)})});
    }else stay.push({...u});
    report.push(r);
  }
  return{units:stay,out,report};
}

function retreat(st,strs){
  const want={},cnt={},report=[],units=st.units.map(u=>({...u}));
  for(const s of strs){const o=parse(s);if(o&&o.k==='R'){const u=st.out.find(x=>pv(x.l)===o.at);if(u&&u.opts.includes(o.to))want[o.at]=o.to}}
  for(const a in want)cnt[pv(want[a])]=(cnt[pv(want[a])]||0)+1;
  for(const u of st.out){const to=want[pv(u.l)],ok=!!to&&cnt[pv(to)]===1;
    if(ok)units.push({p:u.p,t:u.t,l:to});report.push({p:u.p,t:u.t,l:u.l,k:to?'R':'X',to,ok:to?ok:true})}
  return{units,report};
}

const due=(st,p)=>centres(st,p).length-st.units.filter(u=>u.p===p).length;
const sites=(st,p)=>HOME[p].filter(h=>st.owner[h]===p&&!unitAt(st,h));
function buildCount(st,p){const d=due(st,p);return d>0?Math.min(d,sites(st,p).length):d}
const buildLocs=(h,t)=>t==='A'?[h]:!isCoast(h)?[]:SPLIT[h]?SPLIT[h].map(c=>h+'/'+c):[h];

// Steps from a unit's place to its power's nearest home centre, for disbands nobody ordered.
const homeDist={};
for(const p of POWERS)for(const t of['A','F']){const d={},q=[];
  for(const h of HOME[p]){d[h]=0;q.push(h)}
  while(q.length){const a=q.shift();for(const b of IDS)if(d[b]===undefined&&(armyAdj[a].has(b)||Object.keys(fleetAdj).some(l=>pv(l)===a&&fleetProvAdj[l].has(b)))){d[b]=d[a]+1;q.push(b)}}
  homeDist[p+t]=d}
const strays=(st,p)=>st.units.filter(u=>u.p===p).sort((a,b)=>homeDist[p+b.t][pv(b.l)]-homeDist[p+a.t][pv(a.l)]||(a.t<b.t?1:a.t>b.t?-1:0)||(a.l<b.l?-1:1));

function adjust(st,strs){
  let units=st.units.map(u=>({...u}));const report=[];
  for(const p of POWERS){
    let d=buildCount(st,p);const mine=strs.map(parse).filter(Boolean);
    if(d>0)for(const o of mine){
      if(!d||o.k!=='B'||!HOME[p].includes(o.at)||!sites(st,p).includes(o.at)||units.some(u=>pv(u.l)===o.at)||!buildLocs(o.at,o.t).includes(o.to))continue;
      units.push({p,t:o.t,l:o.to});report.push({p,t:o.t,l:o.to,k:'B',ok:true});d--;
    }
    if(d<0){
      const go=[];
      for(const o of mine){const u=unitAt(st,o.at);if(d<0&&o.k==='X'&&u&&u.p===p&&!go.includes(u)){go.push(u);d++}}
      for(const u of strays(st,p)){if(d>=0)break;if(!go.includes(u)){go.push(u);d++}}
      for(const u of go){units=units.filter(x=>x.l!==u.l);report.push({p,t:u.t,l:u.l,k:'X',ok:true})}
    }
  }
  return{units,report};
}

// Advance one phase. Returns {state, report}; phases with nothing to decide are skipped.
function step(st,strs){
  const s={...st,owner:{...st.owner},out:[]};let r;
  if(st.phase==='M'){r=adjudicate(st,strs);s.units=r.units;s.out=r.out;if(r.out.length){s.phase='R';return{state:s,report:r.report}}return{state:endTurn(s),report:r.report}}
  if(st.phase==='R'){r=retreat(st,strs);s.units=r.units;return{state:endTurn(s),report:r.report}}
  r=adjust(st,strs);s.units=r.units;s.phase='M';s.season='S';s.year++;return{state:s,report:r.report};
}
function endTurn(s){
  s.phase='M';
  if(s.season==='S'){s.season='F';return s}
  for(const u of s.units){const q=pv(u.l);if(PROV[q].sc)s.owner[q]=u.p}
  for(const p of POWERS)if(centres(s,p).length>=WIN){s.winner=p;s.over=true;return s}
  if(POWERS.some(p=>buildCount(s,p)!==0)){s.phase='A';return s}
  s.season='S';s.year++;return s;
}

// Orders a unit may be given, for the screen and the computer players.
function options(st,u){
  const me=pv(u.l),moves=steps(u).slice(),cv=[],sup=[],con=[];
  if(u.t==='A')for(const d of convoyReach(st,me))if(!armyAdj[me].has(d))cv.push(d);
  const near=new Set(steps(u).map(pv));
  for(const v of st.units){
    const vp=pv(v.l);if(vp===me)continue;
    const t=new Set();
    if(near.has(vp))t.add(null);
    for(const d of steps(v))if(near.has(pv(d)))t.add(pv(d));
    if(v.t==='A')for(const d of convoyReach(st,vp,new Set(st.units.filter(f=>f.t==='F'&&isSea(f.l)&&f.l!==u.l).map(f=>f.l))))if(near.has(d))t.add(d);
    t.delete(me);if(t.size)sup.push({who:vp,to:[...t]});
  }
  if(u.t==='F'&&isSea(u.l))for(const v of st.units)if(v.t==='A'&&isCoast(v.l)){
    const all=new Set(st.units.filter(f=>f.t==='F'&&isSea(f.l)).map(f=>f.l)),wo=new Set(all);wo.delete(u.l);
    // only offer trips this fleet can be part of
    const seen=new Set([u.l]),q=[u.l];while(q.length){const s=q.pop();for(const x of fleetProvAdj[s])if(all.has(x)&&!seen.has(x)){seen.add(x);q.push(x)}}
    const to=[...convoyReach(st,v.l,seen)];if(to.length)con.push({who:v.l,to});
  }
  return{moves,cv,sup,con};
}
const label=st=>(st.phase==='A'?'Winter':st.season==='S'?'Spring':'Autumn')+' '+st.year;
const phaseName=st=>st.phase==='M'?'Orders':st.phase==='R'?'Retreats':'Builds';
return{POWERS,NAMES,HOME,SPLIT,PROV,IDS,SCS,WIN,pv,isSea,isCoast,armyAdj,fleetAdj,fleetProvAdj,steps,reaches,newGame,unitAt,centres,convoyReach,parse,adjudicate,retreat,adjust,step,due,sites,buildCount,buildLocs,strays,options,label,phaseName};
})();
if(typeof module!=='undefined')module.exports=DIP;
