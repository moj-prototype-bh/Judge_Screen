'use strict';
const Judge = (() => {
  const judge = 'حمد المنصور';
  const topics = {
    civil:'مطالبات أو تعويضات مدنية', contract:'مطالبات عقود المقاولات',
    property:'وضع اليد على العقار', interference:'منع التعرض', partition:'فرز وتجنيب عقار أو مال شائع',
    ownership:'إثبات ملكية عقار', eviction:'إخلاء المأجور أو فسخ عقد الإيجار',
    foreign:'وضع الصيغة التنفيذية على حكم أجنبي', gcc:'وضع الصيغة التنفيذية على حكم خليجي',
    arbitration:'تنفيذ حكم المحكمين', 'bcdr-exec':'تنفيذ حكم تحكيم غرفة البحرين لتسوية المنازعات'
  };
  const roles = { self:'مقدم الطلب لشخصه', agency:'وكيل بوكالة', lawfirm:'ممثل مكتب محاماة', government:'ممثل جهة حكومية' };
  const modes = {full:'قبول بالمبلغ المطلوب', change:'قبول بمبلغ معدّل', yes:'قبول الطلب', reject:'رفض الطلب'};
  const digits = s => String(s).replace(/[٠-٩]/g,c=>'٠١٢٣٤٥٦٧٨٩'.indexOf(c))
    .replace(/[۰-۹]/g,c=>'۰۱۲۳۴۵۶۷۸۹'.indexOf(c)).replace('٫','.').trim();
  function parse(value) {
    const normalized = digits(value);
    if (!/^(?:\d+|\d{1,3}(?:,\d{3})+|\d{1,3}(?:٬\d{3})+)(?:\.\d{1,3})?$/.test(normalized)) return null;
    const [dinars,fraction=''] = normalized.replace(/[,٬]/g,'').split('.');
    const fils = Number(dinars)*1000 + Number(fraction.padEnd(3,'0'));
    return Number.isSafeInteger(fils) && fils>0 ? fils : null;
  }
  function money(value) {
    const n = BigInt(value);
    return (n/1000n).toLocaleString('en-US')+'.'+String(n%1000n).padStart(3,'0');
  }
  function total(list,key) {
    return list.reduce((sum,item)=>sum+BigInt(item[key]??0),0n);
  }
  function field(value,limit=250) {
    if (typeof value!=='string' || value.length>limit || !value.trim()) throw Error('تحقق من اكتمال بيانات الدعوى والطلبات الفرعية.');
    return value.trim();
  }
  function date(value) {
    const day = field(value,60).slice(0,10);
    if(!/^\d{4}-\d{2}-\d{2}$/.test(day) || !Number.isFinite(Date.parse(day)) || new Date(day).toISOString().slice(0,10)!==day)
      throw Error('تاريخ القيد غير صالح.');
    return day;
  }
  function party(p) {
    const words=field(p.name).split(/\s+/);
    if (!p.isApplicant && p.identityType==='personal' && p.lookup?.status==='verified') words.fill('****',2);
    return {id:field(p.id), name:words.join(' '), role:field(p.role)};
  }
  // Whitelist only fields needed for a local review. Never copy identities, payments, contacts or document bodies.
  function registered(d) {
    if(d?.status!=='registered') throw Error('يمكن استيراد الدعاوى المسجلة فقط. لا تظهر المسودات أو الطلبات قيد الإعداد.');
    const number=field(d.registration?.number,50);
    const filed=date(d.registration.date);
    if(!Array.isArray(d.subtopics) || !d.subtopics.length) throw Error('لا توجد طلبات فرعية في هذه الدعوى.');
    const people=(d.parties||[]).map(party);
    const ids=new Set();
    const requests=d.subtopics.map(s=>{
      const id=field(s.id);
      if(ids.has(id)) throw Error('توجد معرّفات مكررة للطلبات في هذه الدعوى.');
      ids.add(id);
      const amount=s.amount==null||s.amount===''?null:parse(s.amount);
      if(amount===null && s.amount!=null && s.amount!=='') throw Error('أحد المبالغ غير صالح. استخدم حتى ثلاث منازل عشرية.');
      const target=s.against==='all' ? 'جميع الخصوم' : s.against ? people.find(p=>p.id===s.against)?.name : 'غير مبيّن في المصدر';
      if(!target) throw Error('تعذر مطابقة أحد الخصوم مع أطراف الدعوى.');
      // Open New Case can omit reason and opponent in the latest amendment.
      const reason=s.reason?field(s.reason,10000):'لم يرد سبب في بيانات الطلب.';
      return {id,name:field(s.name),amount,reason,target};
    });
    const main=d.topic?.main;
    const court=d.topic?.courts?.find(c=>c.id===d.topic.courtId)?.name;
    const applicant=field(d.applicant?.name);
    const role=Object.hasOwn(roles,d.applicant.role)?roles[d.applicant.role]:'مقدم الطلب';
    const title=Object.hasOwn(topics,main)?topics[main]:requests[0].name;
    const documents=(d.files||[]).map(f=>({name:field(f.name,512)}));
    return {id:'onc/'+field(d.id),number,reference:null,title,type:field(d.caseType),court:court?field(court):null,
      room:null,status:'واردة',filed,source:'رفع دعوى',applicant,role,people,requests,documents,
      submitted:d.amendments?.length?date(d.amendments.at(-1).date):filed,hearings:[]};
  }
  function decision(c,r,{mode,value,reason=''}) {
    if(!c.requests.includes(r)) throw Error('الطلب لا ينتمي إلى الدعوى.');
    const financial=r.amount!==null;
    if(!(financial?['full','change','reject']:['yes','reject']).includes(mode)) throw Error('اختر قرارًا مناسبًا للطلب.');
    const accepted=mode==='full'?r.amount:mode==='change'?parse(value):null;
    if(mode==='change' && accepted===null) throw Error('أدخل مبلغًا أكبر من صفر، بحد أقصى ثلاث منازل عشرية.');
    if(mode==='change' && accepted===r.amount) throw Error('المبلغ مطابق للمطلوب. اختر القبول بالمبلغ المطلوب أو أدخل مبلغًا مختلفًا.');
    if((mode==='change' || mode==='reject') && !reason.trim()) throw Error('أدخل سبب القرار قبل المتابعة.');
    return {caseId:c.id,requestId:r.id,requested:r.amount,accepted,mode,reason:reason.trim(),judge,at:new Date().toISOString()};
  }
  // In the civil editor only, N represents a non-final ruling followed by another hearing.
  const finalRuling=(route,j)=>j?.stage==='issued' && !(route==='civil' && j.mode==='N');
  const revision=d=>d?(d.revision??1):0;
  function revise(c,r,previous,values){
    if(finalRuling(c.route,c.step.judgement))throw Error('صدر الحكم النهائي. طلبات هذه الدعوى للقراءة فقط.');
    if(!c.requests.includes(r) || previous && (previous.caseId!==c.id||previous.requestId!==r.id))
      throw Error('تعذرت مطابقة القرار بالطلب.');
    const cancel=values===null;
    if(cancel&&(!previous||previous.cancelled))throw Error('لا يوجد قرار لإلغائه.');
    const next=cancel?{caseId:c.id,requestId:r.id,requested:r.amount,accepted:null,cancelled:true,judge,at:new Date().toISOString()}
      :decision(c,r,values);
    const {history=[],...last}=previous||{};
    return {...next,revision:revision(previous)+1,history:previous?[last,...history]:[]};
  }
  function civilOutcome(c,records) {
    if(c.route!=='civil'||!c.requests.length)return '';
    const byId=new Map(records.filter(d=>d&&d.caseId===c.id).map(d=>[d.requestId,d]));
    let rejected=0,adjusted=false;
    for(const r of c.requests){
      const d=byId.get(r.id);
      if(!d||d.cancelled)return '';
      if(d.mode==='reject')rejected++;
      else if(d.mode==='change')adjusted=true;
      else if(d.mode!==(r.amount===null?'yes':'full'))return '';
    }
    if(rejected===c.requests.length)return 'R';
    return rejected||adjusted?'P':'A';
  }
  // Use only confirmed decisions, in filing order. No inferred reasons or amounts.
  function ruling(c,records,{brief=false,heading='',hearing=''}={}) {
    const byId=new Map(records.filter(d=>d && d.caseId===c.id && !d.cancelled).map(d=>[d.requestId,d]));
    const lines=[],awards=[];
    if(!c.requests.length)return '';
    for(const [i,r] of c.requests.entries()){
      const d=byId.get(r.id);
      if(!d || !(r.amount===null?['yes','reject']:['full','change','reject']).includes(d.mode))return '';
      const label=`الطلب رقم ${String(i+1).padStart(2,'0')} «${r.name}»`;
      let outcome;
      if(d.mode==='reject')outcome=`برفض ${label}`;
      else if(d.mode==='yes')outcome=`بقبول ${label}`;
      else {
        if(!Number.isSafeInteger(d.accepted)||d.accepted<=0)return '';
        const amount=money(d.accepted)+' د.ب';
        outcome=`بقبول ${label} `+(d.mode==='change'?`بمبلغ معدّل قدره ${amount}`:`بكامل المبلغ المطلوب وقدره ${amount}`);
        awards.push(d);
      }
      const reason=d.reason?.trim();
      lines.push(outcome+'.'+(reason?(brief?' ':'\n')+'وسبب القرار «'+reason+'».':''));
    }
    const opening=heading||'حكمت المحكمة';
    const intro=`${opening} في الدعوى رقم ${c.number}`+(brief?'':` بشأن «${c.title}»`)+' بما يأتي';
    const parts=[intro,...lines];
    if(c.requests.some(r=>r.amount!==null)){
      parts.push(`إجمالي المبالغ المحكوم بها ${money(total(awards,'accepted'))} د.ب.`);
    }
    if(hearing)parts.push(hearing);
    return parts.join(brief?'\n':'\n\n').replace(/\r\n?/g,'\n');
  }
  return {judge,modes,parse,money,total,digits,registered,decision,finalRuling,revision,revise,ruling,civilOutcome};
})();
if(typeof module!=='undefined') module.exports=Judge;
