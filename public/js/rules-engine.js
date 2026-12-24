/* ---------- date helpers ---------- */
const pad=n=>String(n).padStart(2,'0');
const isoOf=(y,m,d)=>`${y}-${pad(m+1)}-${pad(d)}`;
const parseIso=iso=>{const [y,m,d]=iso.split('-').map(Number);return{y,m:m-1,d}};
const dayNum=iso=>{const p=parseIso(iso);return Date.UTC(p.y,p.m,p.d)/864e5};
const dow=iso=>{const p=parseIso(iso);return new Date(Date.UTC(p.y,p.m,p.d)).getUTCDay()};
const addDays=(iso,n)=>{const p=parseIso(iso);const t=new Date(Date.UTC(p.y,p.m,p.d+n));return isoOf(t.getUTCFullYear(),t.getUTCMonth(),t.getUTCDate())};
const daysIn=(y,m)=>new Date(Date.UTC(y,m+1,0)).getUTCDate();
const be=y=>y+543;
const shortDate=iso=>{const p=parseIso(iso);return `${DOW_S[dow(iso)]} ${p.d} ${TH_MS[p.m]}`};
const ymOf=(y,m)=>`${y}-${pad(m+1)}`;
const monthPrefix=()=>ymOf(state.year,state.month);
const monthTitle=()=>`${TH_M[state.month]} ${be(state.year)}`;
function shiftYm(d){let y=state.year,m=state.month+d;while(m<0){m+=12;y--}while(m>11){m-=12;y++}return ymOf(y,m)}
function nextMonthFromToday(){const t=new Date();let y=t.getFullYear(),m=t.getMonth()+1;if(m>11){m=0;y++}return{y,m}}
function hoursOf(sh){const t=(SHIFTS[sh]&&SHIFTS[sh].time)||'';const r=t.match(/(\d{1,2}):(\d{2})\D+(\d{1,2}):(\d{2})/);if(!r)return 8;let h=(+r[3]+r[4]/60)-(+r[1]+r[2]/60);if(h<=0)h+=24;return Math.round(h*10)/10}

const holCache={};
function baseHolidays(y){
  if(holCache[y])return holCache[y];
  const map={};
  for(const k in YEAR_HOL)if(k.startsWith(y+'-'))map[k]=YEAR_HOL[k]; // ใส่ก่อน เพื่อให้วันชดเชยของวันหยุดตายตัวไม่ทับ
  FIXED_HOL.forEach(([m,d,n])=>{map[isoOf(y,m-1,d)]=n});
  FIXED_HOL.forEach(([m,d,n])=>{
    const iso=isoOf(y,m-1,d),w=dow(iso);
    if(w===0||w===6){let t=Date.UTC(y,m-1,d);
      for(let k=0;k<10;k++){t+=864e5;const dt=new Date(t);const i2=isoOf(dt.getUTCFullYear(),dt.getUTCMonth(),dt.getUTCDate());const w2=dt.getUTCDay();
        if(w2!==0&&w2!==6&&!map[i2]){map[i2]='ชดเชย'+n;break;}}}
  });
  return holCache[y]=map;
}
function holidayName(iso){
  if(iso in state.holidayOverrides)return state.holidayOverrides[iso];
  const y=parseIso(iso).y;return baseHolidays(y)[iso]||baseHolidays(y-1)[iso]||'';
}
const isWeekend=iso=>{const w=dow(iso);return w===0||w===6};
const isOff=iso=>isWeekend(iso)||!!holidayName(iso);

/* ---------- slots ---------- */
/* วันที่ห้ามมี OT: วันหยุด (เสาร์-อาทิตย์/นักขัตฤกษ์) และวันที่ใช้คิวนักขัตฤกษ์ (รวมวันทำงานที่คั่น) */
const otBlockedDay=iso=>state.rules.noOtOnOff!==false&&(isOff(iso)||isHolQueueDay(iso));
const needFor=(iso,slot)=>{if(SLOTM[slot]&&SLOTM[slot].ot&&otBlockedDay(iso))return 0;return((isOff(iso)?state.rules.needOff:state.rules.need)[slot])||0};
/* ประเภทเวรของช่อง: ot | hol (วันที่ใช้คิวนักขัตฤกษ์) | base (วันธรรมดา + เสาร์-อาทิตย์ปกติ) */
const dutyType=(iso,slot)=>SLOTM[slot].ot?'ot':isHolQueueDay(iso)?'hol':'base';
const usedSlots=()=>SLOTS.filter(s=>(state.rules.need[s.key]||0)>0||(state.rules.needOff[s.key]||0)>0);
const maxNeed=slot=>Math.max(state.rules.need[slot]||0,state.rules.needOff[slot]||0);
const eligible=(st,slot)=>{const s=SLOTM[slot];return !!st&&s.elig.includes(st.pos)&&(s.ot?st.ot!==false:st.oc!==false)};
// มีสิทธิ์ขึ้นเวรนักขัตฤกษ์ไหม (st.hol===false = ไม่ขึ้นเวรนักขัตฤกษ์ แต่ยังขึ้นเวรพื้นฐานได้)
const eligibleOn=(st,iso,slot)=>eligible(st,slot)&&!(st.hol===false&&dutyType(iso,slot)==='hol');
function monthDays(){const n=daysIn(state.year,state.month);return Array.from({length:n},(_,i)=>isoOf(state.year,state.month,i+1))}
function shiftsOf(iso){const arr=isOff(iso)?state.rules.offShifts:state.rules.weekdayShifts;return SH_ORDER.filter(s=>arr.includes(s))}
function monthSlots(){
  const out=[];
  monthDays().forEach(iso=>{const off=isOff(iso);shiftsOf(iso).forEach(sh=>SLOTS.forEach(s=>{
    for(let i=0;i<needFor(iso,s.key);i++)out.push({iso,shift:sh,pos:s.key,idx:i,key:`${iso}|${sh}|${s.key}|${i}`,off,ot:s.ot});
  }))});
  return out;
}
function keyValid(k){const [iso,sh,pos,i]=k.split('|');return !!SLOTM[pos]&&shiftsOf(iso).includes(sh)&&(+i)<needFor(iso,pos)}
function idxEntry(k){const [iso,sh,pos]=k.split('|');const type=dutyType(iso,pos);return{key:k,iso,shift:sh,pos,ot:type==='ot',type,hol:type==='hol',dn:dayNum(iso),off:isOff(iso)}}
function idxAdd(idx,id,k){(idx[id]=idx[id]||[]).push(idxEntry(k))}
function buildIndex(asg){
  const idx={};
  for(const k in asg){const a=asg[k];if(!a||!a.id||!keyValid(k))continue;idxAdd(idx,a.id,k);}
  return idx;
}
const person=id=>state.staff.find(s=>s.id===id);
/* เรียงรายชื่อสำหรับแสดงผล: ตามตำแหน่ง แล้ว
   state.staffSort==='manual' → ตามลำดับใน state.staff (ผู้ใช้เลื่อนเอง)
   อื่น ๆ → คนที่ไม่อยู่เวรประจำ (เช่น OT เท่านั้น) ก่อน → ชื่อ ก–ฮ */
const POS_ORDER=Object.fromEntries(POS.map((p,i)=>[p.key,i]));
const sortStaff=list=>{const at=new Map(state.staff.map((s,i)=>[s.id,i]));
  return list.slice().sort((a,b)=>(POS_ORDER[a.pos]-POS_ORDER[b.pos])||(state.staffSort==='manual'?at.get(a.id)-at.get(b.id):
    ((a.oc!==false)-(b.oc!==false))||String(a.name||'').localeCompare(String(b.name||''),'th')));};
const staffOf=pos=>sortStaff(state.staff.filter(s=>s.pos===pos));
const fullName=id=>{const p=person(id);return p?'คุณ'+p.name:'(ไม่พบชื่อ)'};
const firstName=id=>{const p=person(id);return p?p.name.split(' ')[0]:'?'};
const slotWord=x=>x.ot?'OT':SHIFTS[x.shift].label;

/* ---------- rules ---------- */
/* ปัญหาของการให้ id อยู่ช่อง key — ทุกข้อมี c (หมวด) ไว้สรุปสาเหตุที่จัดไม่ได้ */
const PROB_CAT={elig:'ไม่มีสิทธิ์ขึ้นเวรนี้',leave:'ลา / ไม่ว่าง',dup:'อยู่เวรนี้แล้ว',sameDay:'มีเวรอื่นวันเดียวกัน',gap:'เวรห่างไม่ถึงกำหนด',
  consec:'เวรติดกัน',otNext:'OT วันถัดจากเวร',conflict:'ห้ามอยู่เวรร่วมกัน',cap:'เกินจำนวนเวร/เดือน'};
function problems(key,id,idx){
  const [iso,sh,slot]=key.split('|');const dn=dayNum(iso);const r=state.rules;const res=[];const off=isOff(iso);const isOT=SLOTM[slot].ot;
  const typ=dutyType(iso,slot);const st=person(id);
  if(st&&!eligible(st,slot))res.push({t:isOT?'ไม่ได้รับ OT':'ไม่อยู่ในเวร OC ของตำแหน่งนี้',lv:1,c:'elig'});
  else if(st&&!isOT&&(st.noShift||[]).includes(sh))res.push({t:'ไม่ขึ้นเวร'+SHIFTS[sh].label,lv:1,c:'elig'});
  else if(st&&typ==='hol'&&st.hol===false)res.push({t:'ไม่ขึ้นเวรนักขัตฤกษ์',lv:1,c:'elig'});
  if(state.unavail[id]&&state.unavail[id][iso])res.push({t:'ไม่ว่าง / ลา วันนี้',lv:2,c:'leave'});
  const mine=(idx[id]||[]).filter(x=>x.key!==key);const gap=+r.minGap||0;
  for(const x of mine){
    const diff=x.dn-dn,ad=Math.abs(diff);
    if(diff===0){
      if(x.shift===sh&&x.pos===slot)res.push({t:'อยู่ในเวรนี้แล้ว',lv:2,c:'dup'});
      else if(x.ot||isOT)res.push({t:'มีเวร'+slotWord(x)+'วันเดียวกัน',lv:1,c:'sameDay'});
      else if(off&&r.holidaySame&&x.pos===slot){}
      else if(r.noSameDay)res.push({t:'มีเวร'+slotWord(x)+'วันเดียวกัน',lv:1,c:'sameDay'});
    }else if(!x.ot&&!isOT){
      // เวรพื้นฐาน/นักขัตฤกษ์ต้องมีวันว่างเต็มคั่นอย่างน้อย minGap วัน (ตรวจข้ามเดือนด้วย เพราะ idx มีเดือนก่อน/ถัดไป)
      if(gap>0&&ad<=gap)res.push({t:`เวรห่างไม่ถึง ${gap} วันเต็ม (มี${DUTY_TH[x.type]} ${shortDate(x.iso)})`,lv:1,c:'gap'});
      else if(ad===1){
        const prevSh=diff<0?x.shift:sh,nextSh=diff<0?sh:x.shift;
        if(r.noConsecDays)res.push({t:'ติดเวร '+shortDate(x.iso)+' (ห้ามขึ้นวันติดกัน)',lv:1,c:'consec'});
        else if(r.evNextMorning&&prevSh==='A'&&nextSh==='M')res.push({t:SHIFTS[prevSh].label+'ต่อเช้าวันรุ่งขึ้น ('+shortDate(x.iso)+')',lv:1,c:'consec'});
        else if(r.noSameShiftConsec&&x.shift===sh)res.push({t:'เวร'+SHIFTS[sh].label+'ติดกัน 2 วัน ('+shortDate(x.iso)+')',lv:1,c:'consec'});
      }
    }else if(r.otAfterBase!==false&&ad===1){
      // ห้าม OT วันถัดจากเวรพื้นฐาน/นักขัตฤกษ์ของคนเดียวกัน (OT วันก่อนเวรทำได้)
      if(isOT&&!x.ot&&diff===-1)res.push({t:`OT วันถัดจาก${DUTY_TH[x.type]} (${shortDate(x.iso)})`,lv:1,c:'otNext'});
      else if(!isOT&&x.ot&&diff===1)res.push({t:`มี OT วันรุ่งขึ้น (${shortDate(x.iso)}) — ห้าม OT หลังเวร`,lv:1,c:'otNext'});
    }
  }
  // กฎห้ามอยู่เวรร่วมกัน (rules.conflicts): กลุ่ม a (ช่อง aSlot, ประเภท aType) ห้ามอยู่วัน/เวรเดียวกับกลุ่ม b (ช่อง bSlot, ประเภท bType)
  for(const c of (r.conflicts||[])){
    const sideOf=(pid,sl,ty,grp,gs,gt)=>grp.includes(pid)&&(!gs||gs==='any'||gs===sl)&&(!gt||gt==='any'||gt===ty);
    [[c.a,c.aSlot,c.aType,c.b,c.bSlot,c.bType],[c.b,c.bSlot,c.bType,c.a,c.aSlot,c.aType]].forEach(([g1,s1,t1,g2,s2,t2])=>{
      if(!sideOf(id,slot,typ,g1||[],s1,t1))return;
      for(const oid of g2||[]){if(oid===id)continue;
        if((idx[oid]||[]).some(x=>x.key!==key&&x.iso===iso&&(c.scope!=='shift'||x.ot===isOT&&x.shift===sh)&&sideOf(oid,x.pos,x.type,g2,s2,t2)))
          res.push({t:'ห้ามอยู่'+(c.scope==='shift'?'เวรเดียวกับ':'วันเดียวกับ')+' คุณ'+firstName(oid)+(c.note?' ('+c.note+')':''),lv:1,c:'conflict'});}
    });
  }
  const mp=monthPrefix();const inMonth=mine.filter(x=>x.iso.startsWith(mp)&&!x.ot);
  if(iso.startsWith(mp)&&!isOT){
    // นับรวมเวรนักขัตฤกษ์ในยอดเวรพื้นฐานรายเดือน (เวรวันหยุดคนเดียวทั้งวันนับตามจำนวนเวร)
    if(r.maxPer>0&&inMonth.length+1>r.maxPer)res.push({t:'เกิน '+r.maxPer+' เวร/เดือน',lv:1,c:'cap'});
    if(r.maxOffPer>0&&off&&inMonth.filter(x=>x.off).length+1>r.maxOffPer)res.push({t:'เวรวันหยุดเกิน '+r.maxOffPer+' เวร',lv:1,c:'cap'});
  }
  const seen=new Set();return res.filter(p=>seen.has(p.t)?false:(seen.add(p.t),true));
}
/* สาเหตุที่ช่องนี้หาคนไม่ได้ — สรุปจากผู้มีสิทธิ์ทุกคน */
function whyUnfilled(key,idx){
  const keys=pairKeys(key);const [iso,,slot]=key.split('|');
  const el=state.staff.filter(s=>eligible(s,slot));
  if(!el.length)return `ไม่มีผู้มีสิทธิ์ขึ้น ${SLOTM[slot].short} (บุคลากรไม่เพียงพอ)`;
  const cnt={};let free=0;
  el.forEach(s=>{const pr=unitProblems(keys,s.id,idx);if(!pr.length){free++;return}
    [...new Set(pr.map(p=>p.c))].forEach(c=>cnt[c]=(cnt[c]||0)+1);});
  if(free)return `มีผู้ว่าง ${free} คน — กด “ให้ระบบหาคนแทน”`;
  return `ผู้มีสิทธิ์ ${el.length} คนติดเงื่อนไขทั้งหมด: `+Object.entries(cnt).sort((a,b)=>b[1]-a[1]).map(([c,n])=>`${PROB_CAT[c]||c} ${n}`).join(', ');
}
function pairKeys(key){
  const [iso,,pos,i]=key.split('|');
  if(!SLOTM[pos].ot&&state.rules.holidaySame&&isOff(iso)){const ks=shiftsOf(iso).map(s=>`${iso}|${s}|${pos}|${i}`);if(ks.length>1)return ks;}
  return[key];
}
function pairMismatch(key,asg){const ids=pairKeys(key).map(k=>asg[k]&&asg[k].id).filter(Boolean);return new Set(ids).size>1}
function unitProblems(keys,id,idx){const all=[];keys.forEach(k=>all.push(...problems(k,id,idx)));const seen=new Set();return all.filter(p=>seen.has(p.t)?false:(seen.add(p.t),true))}
function slotIssues(key,a,idx){
  const pr=problems(key,a.id,idx);const ks=pairKeys(key);
  if(ks.length>1&&key===ks[ks.length-1]&&pairMismatch(key,state.assign))pr.push({t:'วันหยุด: ทุกเวรของวันควรเป็นคนเดียวกัน',lv:1});
  return pr;
}
function unitLabel(keys){const p=keys[0].split('|')[2];return SLOTM[p].ot?'OT':keys.map(k=>SHIFTS[k.split('|')[1]].label).join('+')}
/* all = เวรพื้นฐาน + นักขัตฤกษ์ (ยอดภาระเวรรายเดือน), base/hol แยกประเภท, ot แยกต่างหาก */
function monthCounts(idx,id){const mp=monthPrefix();const l=(idx[id]||[]).filter(x=>x.iso.startsWith(mp));const oc=l.filter(x=>!x.ot);const hol=oc.filter(x=>x.hol).length;
  return{all:oc.length,base:oc.length-hol,hol,off:oc.filter(x=>x.off).length,ot:l.length-oc.length,list:l}}

/* ---------- auto scheduling ---------- */
/* เวรสะสมย้อนหลัง 12 เดือน (ก่อนเดือนที่เปิดอยู่) — ใช้เฉลี่ยเวรข้ามเดือน/ข้ามปี */
/* เวรสะสมของเดือนอื่น (ไม่รวมเดือนที่เปิดอยู่) — ถ้าตั้งช่วงเวลาจัดตาราง (planRange) และเดือนนี้อยู่ในช่วง
   ใช้ทุกเดือนในช่วงนั้น (ทั้งก่อนและหลังเดือนนี้ที่จัดไว้แล้ว) ไม่งั้นใช้ 12 เดือนก่อนหน้า */
let HIST={};
function rangeActive(){const r=state.planRange;const cur=monthPrefix();return !!(r&&r.from&&r.to&&r.from<=cur&&cur<=r.to)}
function histWindow(){return rangeActive()?{from:state.planRange.from,to:state.planRange.to}:{from:shiftYm(-12),to:shiftYm(-1)}}
async function loadHistory(){
  HIST={};resetDayCache();if(isNurse())return;
  let docs={};try{docs=await B.listMonths(unitId)}catch(e){console.error(e);return}
  const cur=monthPrefix(),w=histWindow(),t={};
  for(const ym in docs){if(ym===cur||ym<w.from||ym>w.to)continue;
    const as=(docs[ym]&&docs[ym].assign)||{};
    for(const k in as){const a=as[k];if(!a||!a.id)continue;const [iso,sh,pos]=k.split('|');if(sh==='N'||!SLOTM[pos])continue;
      const c=t[a.id]=t[a.id]||{all:0,hol:0,off:0,ot:0};
      if(SLOTM[pos].ot)c.ot++;else{c.all++;if(isOff(iso))c.off++;if(isHolQueueDay(iso))c.hol++;}}}
  // คนที่ยังไม่มีประวัติ (เพิ่งเข้าใหม่) ใช้ค่าเฉลี่ยของตำแหน่งเดียวกัน จะได้ไม่ถูกจัดเวรถล่มทลาย
  POS.forEach(p=>{const ms=state.staff.filter(s=>s.pos===p.key&&s.oc!==false);const w=ms.filter(s=>t[s.id]);
    if(!w.length)return;const avg=f=>Math.round(w.reduce((a,s)=>a+t[s.id][f],0)/w.length);
    ms.forEach(s=>{if(!t[s.id])t[s.id]={all:avg('all'),hol:avg('hol'),off:avg('off'),ot:avg('ot'),est:true}})});
  HIST=t;
}
function effCounts(idx,id){const c=monthCounts(idx,id),h=HIST[id]||{all:0,hol:0,off:0,ot:0};return{all:c.all+h.all,hol:c.hol+(h.hol||0),off:c.off+h.off,ot:c.ot+h.ot}}
function variance(a){if(!a.length)return 0;const m=a.reduce((s,x)=>s+x,0)/a.length;return a.reduce((s,x)=>s+(x-m)**2,0)/a.length}
/* ---------- หมุนเวรตามคิว (OT ทุกวันที่มีช่อง OT + เวรประจำวันนักขัตฤกษ์) ----------
   rules.rotation = {on, start:'YYYY-MM-DD', otrn:[ids], otpn:[ids], hol:{senior,junior,pn}}
   คิวไล่ทีละวัน: คนที่ถึงคิวแต่ติดกฎ (ลา/มีเวรวันเดียวกัน) ถูกข้าม แต่ยังอยู่หัวคิว
   ช่องที่มีคนอยู่แล้ว (ล็อก/แก้มือ) นับว่าคนนั้นใช้คิวแล้ว */
const ROT_KINDS=[
  {k:'holSenior',slot:'senior',hol:true,label:'นักขัตฤกษ์ · RN Senior'},
  {k:'holJunior',slot:'junior',hol:true,label:'นักขัตฤกษ์ · RN Junior'},
  {k:'holPn',slot:'pn',hol:true,label:'นักขัตฤกษ์ · PN'},
  {k:'otrn',slot:'otrn',hol:false,label:'OT RN'},
  {k:'otpn',slot:'otpn',hol:false,label:'OT PN'}];
const rotOn=()=>!!(state.rules.rotation&&state.rules.rotation.on);
const rotStart=()=>(state.rules.rotation&&state.rules.rotation.start)||'';
// ลำดับคิวที่ตั้งไว้ — ถ้ายังไม่ได้ตั้ง ใช้ทุกคนที่มีสิทธิ์ตามลำดับรายชื่อในแผนก
const rotDefault=kind=>state.staff.filter(s=>eligible(s,kind.slot)&&!(kind.hol&&s.hol===false)).map(s=>s.id);
function rotOrder(kind){const r=state.rules.rotation||{};const l=(kind.hol?(r.hol||{})[kind.slot]:r[kind.slot])||[];return l.length?l.slice():rotDefault(kind)}
function rotKindOf(iso,pos){
  if(!rotOn()||iso<rotStart())return null;
  if(SLOTM[pos].ot)return ROT_KINDS.find(k=>!k.hol&&k.slot===pos);
  if(isHolQueueDay(iso))return ROT_KINDS.find(k=>k.hol&&k.slot===pos)||null;
  return null;
}
/* วันที่ใช้คิวนักขัตฤกษ์:
   1) วันนักขัตฤกษ์ + เสาร์-อาทิตย์ที่ติดกัน (ช่วงวันหยุดต่อเนื่องที่มีวันนักขัตฤกษ์อยู่)
   2–3) ถ้าช่วงวันหยุดนั้นห่างจากเสาร์-อาทิตย์/วันหยุดอีกช่วงแค่ 1 วันทำงาน → วันทำงานที่คั่น + วันหยุดอีกช่วงนั้นเข้าคิวด้วย */
function offBlock(iso){let a=iso,b=iso;while(isOff(addDays(a,-1)))a=addDays(a,-1);while(isOff(addDays(b,1)))b=addDays(b,1);return[a,b]}
function blockHasHol([a,b]){for(let d=a;d<=b;d=addDays(d,1))if(holidayName(d))return true;return false}
const HQ_CACHE=new Map();
function resetDayCache(){HQ_CACHE.clear()}
function isHolQueueDay(iso){let v=HQ_CACHE.get(iso);if(v===undefined){v=isHolQueueDayRaw(iso);HQ_CACHE.set(iso,v)}return v}
function isHolQueueDayRaw(iso){
  if(!isOff(iso)){const p=addDays(iso,-1),n=addDays(iso,1);
    return isOff(p)&&isOff(n)&&(blockHasHol(offBlock(p))||blockHasHol(offBlock(n)));}
  const blk=offBlock(iso);if(blockHasHol(blk))return true;
  const p2=addDays(blk[0],-2),n2=addDays(blk[1],2);
  return (isOff(p2)&&blockHasHol(offBlock(p2)))||(isOff(n2)&&blockHasHol(offBlock(n2)));
}
function rotStartQueue(kind){
  const order=rotOrder(kind);const ok=id=>order.includes(id)&&eligible(person(id),kind.slot)&&!(kind.hol&&person(id).hol===false);
  const useOrder=!rotPrevQueue||!rotPrevQueue[kind.k]||shiftYm(-1)<rotStart().slice(0,7);
  const q=(useOrder?order:rotPrevQueue[kind.k]).filter(ok);
  order.forEach(id=>{if(ok(id)&&!q.includes(id))q.push(id)});
  return q;
}
/* phase: 'hol' | 'ot' · simulate=true: ไม่เติมช่องว่าง แค่นับคิวจากที่จัดไว้ · until: หยุดก่อนวันนี้ */
/* วันที่กำหนดคนตายตัว (rules.rotation.pins = {'YYYY-MM-DD':{senior:id,junior:id,pn:id}}) เช่น ตาราง 1–3 ม.ค. 2570
   ใส่ทับช่องเดิมก่อนเดินคิว แล้วนับว่าคนนั้นใช้คิวแล้ว คิวจึงไล่ต่อจากตารางนี้ */
function applyPins(asg){
  const pins=(state.rules.rotation&&state.rules.rotation.pins)||{};
  for(const iso of monthDays()){const p=pins[iso];if(!p)continue;
    ROT_KINDS.filter(k=>k.hol).forEach(kind=>{const id=p[kind.slot];if(!id||!person(id)||rotKindOf(iso,kind.slot)!==kind)return;
      const sh=shiftsOf(iso)[0];if(!sh||!needFor(iso,kind.slot))return;
      pairKeys(`${iso}|${sh}|${kind.slot}|0`).forEach(k=>{asg[k]={id,locked:false,rot:true,pin:true}});});}
}
/* log (ถ้าส่งมา) รับเหตุการณ์คิว: {iso,k,id,skip:[{id,why}],out?} — คนที่ถูกข้ามยังอยู่หัวคิว (ไม่ถูกตัดสิทธิ์)
   why = เหตุผลที่ไม่พร้อม หรือ '' ถ้าไม่มีเหตุ (ข้ามด้วยการแก้มือ — ถือว่าผิดลำดับคิว) */
function applyRotation(asg,phase,simulate,until,log){
  if(phase==='hol'&&!simulate)applyPins(asg);
  const idx=buildIndex(asg);const queues={};let unfilled=0;const pins=(state.rules.rotation&&state.rules.rotation.pins)||{};
  ROT_KINDS.filter(k=>phase==='hol'?k.hol:!k.hol).forEach(kind=>{
    const q=rotStartQueue(kind);
    for(const iso of monthDays()){
      if(until&&iso>=until)break;
      if(rotKindOf(iso,kind.slot)!==kind)continue;
      const seen=new Set();
      shiftsOf(iso).forEach(sh=>{for(let i=0;i<needFor(iso,kind.slot);i++){
        const ks=pairKeys(`${iso}|${sh}|${kind.slot}|${i}`);if(seen.has(ks[0]))continue;seen.add(ks[0]);
        const pre=ks.map(k=>asg[k]).find(a=>a&&a.id);let id=pre?pre.id:null;
        if(!id&&!simulate){id=q.find(x=>!unitProblems(ks,x,idx).length)||null;if(!id)unfilled+=ks.length;}
        if(!id){if(log)log.push({iso,k:kind.k,id:null,skip:q.map(x=>({id:x,why:unitProblems(ks,x,idx).map(p=>p.t).join(', ')}))});continue;}
        if(!simulate)ks.forEach(k=>{if(asg[k]&&asg[k].id)return;asg[k]={id,locked:false,rot:true};idxAdd(idx,id,k);});
        const j=q.indexOf(id);
        if(log){const pinned=pins[iso]&&pins[iso][kind.slot]===id;
          log.push({iso,k:kind.k,id,skip:j>0?q.slice(0,j).map(x=>({id:x,why:pinned?'กำหนดคนตายตัว':unitProblems(ks,x,idx).map(p=>p.t).join(', ')})):[],out:j<0});}
        if(j>=0){q.splice(j,1);q.push(id);}
      }});
    }
    queues[kind.k]=q;
  });
  return{queues,unfilled};
}
/* คิวตอนสิ้นเดือนปัจจุบัน (คำนวณจากเวรที่จัดจริง) — บันทึกลง months/{YYYY-MM}.rotQueue ให้เดือนถัดไปต่อคิว */
function rotEndQueues(log){
  if(!rotOn()||monthPrefix()<rotStart().slice(0,7))return null;
  const a=Object.assign({},state.assign);
  return Object.assign(applyRotation(a,'hol',true,null,log).queues,applyRotation(a,'ot',true,null,log).queues);
}
/* คิว + ประวัติการได้รับเวร/ข้ามคิวของเดือนนี้ (คำนวณจากเวรที่จัดจริง) */
function rotReport(){const log=[];const queues=rotEndQueues(log);if(!queues)return null;log.sort((a,b)=>a.iso<b.iso?-1:a.iso>b.iso?1:0);return{queues,log}}
/* ลำดับคิวของช่องหนึ่ง ณ วันนั้น (ใช้เรียงผู้สมัครในหน้าต่างเลือกคน) */
function rotQueueAt(iso,pos){
  const kind=rotKindOf(iso,pos);if(!kind)return null;
  return applyRotation(Object.assign({},state.assign),kind.hol?'hol':'ot',true,iso).queues[kind.k];
}

function autoFill(mode){
  resetDayCache();const all=monthSlots();const mk=new Set(all.map(s=>s.key));const rot=rotOn();
  const slots=all.filter(s=>!(rot&&rotKindOf(s.iso,s.pos))).sort((a,b)=>(a.ot-b.ot));
  const curIdx=buildIndex(state.assign);const base={};
  for(const k in state.assign){
    const a=state.assign[k];if(!a||!a.id)continue;
    if(!mk.has(k)){if(keyValid(k))base[k]=a;continue;}
    if(mode==='keepLocked'&&a.locked)base[k]=a;
    if(mode==='fix'){const pr=problems(k,a.id,curIdx);const mm=pairMismatch(k,state.assign);
      if((!pr.length&&!mm)||(a.locked&&!pr.some(p=>p.lv===2)))base[k]=a;}
  }
  // จัดตามคิวก่อน: วันนักขัตฤกษ์ แล้ว OT (ลำดับคิว OT ต้องตรงทุกวัน) — เวรประจำที่เหลือจะเกลี่ยโดยหลบคนที่อยู่ OT วันนั้น
  const rotHol=rot?applyRotation(base,'hol').unfilled:0;
  const rotOt=rot?applyRotation(base,'ot').unfilled:0;
  const iters=mode==='fix'?150:300;let best=null;
  for(let it=0;it<iters;it++){
    const asg=Object.assign({},base);const idx=buildIndex(asg);let unfilled=0;
    for(const s of slots){
      if(asg[s.key])continue;
      const all=pairKeys(s.key);const ks=all.filter(k=>!asg[k]);
      const pre=all.map(k=>asg[k]).find(a=>a&&a.id);
      let bp=null,bs=Infinity;const dn=dayNum(s.iso);
      if(pre){const p=person(pre.id);if(p&&!unitProblems(ks,p.id,idx).length)bp=p;}
      if(!bp)for(const p of state.staff){
        if(!eligible(p,s.pos)||unitProblems(ks,p.id,idx).length)continue;
        const c=effCounts(idx,p.id);
        let sc=s.ot?c.ot*10+c.all*3+Math.random()*7:c.all*10+(s.off?c.off*16:0)+Math.random()*7;
        if(!s.ot)for(const x of idx[p.id]||[]){if(x.ot)continue;const d=Math.abs(x.dn-dn);if(d<=4)sc+=(5-d)*3;}
        if(sc<bs){bs=sc;bp=p;}
      }
      if(bp)ks.forEach(k=>{asg[k]={id:bp.id,locked:false};idxAdd(idx,bp.id,k);});
      else{unfilled+=ks.length;ks.forEach(k=>asg[k]=null);}
    }
    for(const k in asg)if(asg[k]===null)delete asg[k];
    let score=unfilled*1e5;
    POS.forEach(p=>{const ids=state.staff.filter(s=>s.pos===p.key&&s.oc!==false).map(s=>s.id);
      score+=variance(ids.map(id=>effCounts(idx,id).all))*60+variance(ids.map(id=>effCounts(idx,id).off))*90;});
    ['otrn','otpn'].forEach(sl=>{const ids=state.staff.filter(s=>eligible(s,sl)).map(s=>s.id);score+=variance(ids.map(id=>effCounts(idx,id).ot))*40;});
    if(!best||score<best.score)best={asg,score,unfilled};
  }
  mk.forEach(k=>{delete state.assign[k]});
  mk.forEach(k=>{if(best.asg[k])state.assign[k]=best.asg[k]});
  return best.unfilled+rotHol+rotOt;
}

