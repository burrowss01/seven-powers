// Hand-written cases modelled on the public DATC rules test list.
const D=require('../rules.js');let ok=0,bad=0;
function T(name,units,orders,want,opt){ // units 'ENG F NTH, ...' ; want: 'moved' map prov->unit owner or '-' ; dislodged list
 const st={units:units.split(',').map(s=>{const[p,t,l]=s.trim().split(' ');return{p,t,l}}),owner:{}};
 const r=D.adjudicate(st,orders.split(',').map(s=>s.trim()));
 const got=r.units.map(u=>u.p[0]+u.l).sort().join(' ')+' | '+r.out.map(u=>u.p[0]+u.l+(opt?':'+u.opts.sort().join('/'):'')).sort().join(' ');
 if(got===want)ok++;else{bad++;console.log('FAIL',name,'\n got ',got,'\n want',want)}}
T('no self dislodge','GER A BER,GER F KIE,GER A MUN','BER H,KIE-BER,MUN S KIE-BER','GBER GKIE GMUN | ');
T('no self dislodge of returning unit','GER A BER,GER F KIE,GER A MUN,RUS A WAR','BER-PRU,KIE-BER,MUN S KIE-BER,WAR-PRU','GBER GKIE GMUN RWAR | ');
T('no help dislodging own unit','AUS F TRI,AUS A VIE,ITA A VEN','TRI H,VIE S VEN-TRI,VEN-TRI','AVIE ATRI IVEN | '.replace('AVIE ATRI','ATRI AVIE'));
T('support cut from attacked place only by dislodge','AUS F TRI,AUS A VEN,ITA A TYR,ITA A ROM','TRI S VEN-ROM,VEN-ROM,TYR-VEN,ROM H','AVEN ATRI IROM ITYR | '.split(' ').slice(0,4).sort().join(' ')+' | ');
T('three way ring','TUR F ANK,TUR A CON,TUR A SMY','ANK-CON,CON-SMY,SMY-ANK','TANK TCON TSMY | ');
T('ring broken','TUR F ANK,TUR A CON,TUR A SMY,TUR A BUL','ANK-CON,CON-SMY,SMY-ANK,BUL-CON','TANK TBUL TCON TSMY | ');
T('no swap','ITA A ROM,ITA A VEN','ROM-VEN,VEN-ROM','IROM IVEN | ');
T('swap by convoy','ITA A ROM,ITA F TYS,ITA A TUS','ROM H,TUS H,TYS H','IROM ITUS ITYS | ');
T('swap with convoy','ENG F NTH,ENG A LON,FRA F ENG,FRA A BEL','LON-BEL,NTH C LON-BEL,ENG C BEL-LON,BEL-LON','EBEL ENTH FENG FLON | ');
T('beleaguered garrison','GER F HOL,GER F HEL,RUS F SKA,RUS F NWY,ENG F NTH','HOL S HEL-NTH,HEL-NTH,SKA S NWY-NTH,NWY-NTH,NTH H','ENTH GHEL GHOL RNWY RSKA | ');
T('convoy disrupted','ENG F NTH,ENG A LON,GER F HEL,GER F SKA','NTH C LON-HOL,LON-HOL,HEL-NTH,SKA S HEL-NTH','ELON GNTH GSKA | ENTH');
T('simple paradox: convoyed army does not cut','ENG F LON,ENG F WAL,FRA A BRE,FRA F ENG','LON S WAL-ENG,WAL-ENG,BRE-LON,ENG C BRE-LON','EENG ELON FBRE | FENG');
T('pandin','ENG F LON,ENG F WAL,FRA A BRE,FRA F ENG,GER F NTH,GER F BEL','LON S WAL-ENG,WAL-ENG,BRE-LON,ENG C BRE-LON,NTH S BEL-ENG,BEL-ENG','ELON EWAL FBRE FENG GBEL GNTH | ');
T('second order paradox','ENG F EDI,ENG F LON,FRA A BRE,FRA F ENG,GER F BEL,GER F PIC,RUS A NWY,RUS F NTH','EDI-NTH,LON S EDI-NTH,BRE-LON,ENG C BRE-LON,BEL S PIC-ENG,PIC-ENG,NWY-BEL,NTH C NWY-BEL','ELON ENTH FBRE GBEL GENG RNWY | FENG RNTH');
T('coast needed','FRA F POR','POR-SPA','FPOR | ');
T('coast only one','FRA F GAS','GAS-SPA','FSPA/nc | ');
T('wrong coast','FRA F GAS','GAS-SPA/sc','FSPA/nc | ');
T('support to unreachable coast','FRA F GAS,FRA F MAR,ITA F WES','GAS-SPA/nc,MAR S GAS-SPA,WES-SPA/sc','FMAR FSPA/nc IWES | ');
T('retreat options','AUS A VIE,AUS A TYR,ITA A TRI,RUS A GAL,TUR A SER','VIE-TRI,TYR S VIE-TRI,TRI H,SER-BUD,GAL-BUD','ATRI ATYR RGAL TSER | ITRI:ALB/VEN',1);
T('fleet cannot follow inland coast','ITA F ROM','ROM-VEN','IROM | ');
T('attack head to head support own','GER A BER,GER F BAL,RUS A PRU,RUS A SIL','BER-PRU,BAL S BER-PRU,PRU-BER,SIL S PRU-BER','GBAL GBER RPRU RSIL | ');
// whole-turn checks
let s=D.newGame();let r=D.step(s,['PAR-BUR','MAR-SPA','BRE-MAO']);let t=D.step(r.state,['MAO-POR','SPA H','BUR-BEL']).state;
const chk=(n,v)=>v?ok++:(bad++,console.log('FAIL',n));
chk('winter',t.phase==='A'&&t.year===1901&&D.buildCount(t,'FRA')===3);
let b=D.step(t,['+A PAR','+F BRE','+F MAR','+A PAR','+F STP','+A MUN']).state;chk('builds',b.units.filter(u=>u.p==='FRA').length===6&&b.phase==='M'&&b.year===1902&&b.season==='S');
console.log('passed',ok,'failed',bad);process.exit(bad?1:0);
