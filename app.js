'use strict';
const $ = selector => document.querySelector(selector);
const esc = value => String(value??'').replace(/[&<>"']/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const number = x => `<bdi dir="ltr">${esc(x)}</bdi>`;
const dateText = day => day.slice(0,10).split('-').reverse().join('/');
const dateTag = day => number(dateText(day));
const money = n => n==null?'<span class="muted">—</span>':number(Judge.money(n));
const bd = n => n==null?'غير مالي':money(n)+' <small>د.ب</small>';
const stamp = iso => new Intl.DateTimeFormat('en-GB',{dateStyle:'short',timeStyle:'short',timeZone:'Asia/Bahrain'}).format(new Date(iso));
const button = (action,label,symbol='',classes='btn',attrs='') =>
  `<button type="button" class="${classes}" data-action="${action}" ${attrs}>${symbol?icon(symbol):''}${label}</button>`;
const smallButton = (action,title,symbol,attrs='')=>button(action,'',symbol,'square',`title="${title}" aria-label="${title}" ${attrs}`);
const empty = (title,hint='')=>`<div class="empty">${icon('folder')}<strong>${title}</strong>${hint}</div>`;
const choices = (items,current) => items.map(([id,label])=>`<option value="${esc(id)}" ${id===current?'selected':''}>${esc(label)}</option>`).join('');
const fields = list => `<dl class="fields">${list.map(([label,value])=>`<div><dt>${label}</dt><dd>${value||'—'}</dd></div>`).join('')}</dl>`;
const modal=$('#modal');
const ui={area:'search',tab:'requests',search:'',status:'',sort:'default',page:1,filter:'',pending:false,selected:examples.cases[0].id};
const size=5;
let cases=[],decisions=[],decisionRecords=[],local={cases:[],decisions:[]},temporary=false,saving=false;
let toastTimer,imports=[],channel;
const current = ()=>cases.find(c=>c.id===ui.selected);
const lastRecord=(c,r)=>decisionRecords.find(d=>d.caseId===c.id && d.requestId===r.id);
const requestsLocked=c=>Judge.finalRuling(c.route,c.step.judgement);
const findDecision = (c,r)=>decisions.find(d=>d.caseId===c.id && d.requestId===r.id);
const pending = c=>c.requests.filter(r=>!findDecision(c,r)).length;
const actionable=c=>requestsLocked(c)?0:pending(c);
const remainingLabel=c=>pending(c)?pending(c)+(requestsLocked(c)?' دون قرار':' قيد المراجعة'):'تم البت';
const bucket = d=>!d?'waiting':d.mode==='reject'?'rejected':'accepted';
const statusLabels={waiting:'قيد المراجعة',accepted:'مقبول',rejected:'مرفوض'};
const caseStatus = c=>`<span class="status ${c.status==='جارية'?'deferred':c.status==='وارد'?'incoming':''}">${esc(c.status)}</span>`;
function badge(d) {
  const state=bucket(d);
  return `<span class="badge ${state}">${icon({waiting:'clock',accepted:'approved',rejected:'denied'}[state])}${statusLabels[state]}</span>`;
}
function toast(message) {
  clearTimeout(toastTimer);
  $('#toast').textContent=message;
  toastTimer=setTimeout(()=>$('#toast').textContent='',4200);
}
function merge() {
  cases=[...local.cases.slice().reverse(),...examples.cases].map(enrichCase);
  // A saved cancellation must mask the sample decision as well as any previous user decision.
  const unmodified=examples.decisions.filter(d=>!local.decisions.some(s=>s.caseId===d.caseId && s.requestId===d.requestId));
  decisionRecords=[...local.decisions,...unmodified.map(d=>({...d,revision:0}))];
  decisions=decisionRecords.filter(d=>!d.cancelled);
}
async function start() {
  try {
    local=await storage.load();
  } catch {
    temporary=true;
    $('#banner').textContent='الحفظ المحلي غير متاح. ستفقد التغييرات عند إغلاق الصفحة أو تحديثها.';
  }
  merge();
  render();
  if(!temporary && 'BroadcastChannel' in window) {
    channel=new BroadcastChannel('civil-judge-demo-v1');
    channel.onmessage=async()=>{
      try {
        if(modal.open || ui.area==='judgement') {
          toast('تغيّر السجل في نافذة أخرى. ستُراجع النسخة عند الحفظ.');
          return;
        }
        local=await storage.load();merge();render();
      }
      catch { toast('تعذر تحديث البيانات. أعد تحميل الصفحة.'); }
    };
  }
}
function header() {
  const navigation=[['search','سجل الدعاوى','folder'],['sessions','جدول الجلسات','calendar'],['history','سجل القرارات','gavel']];
  $('#top').innerHTML=`<div class="top-inner">
    <div class="brand"><img src="scales.svg" width="48" height="48" alt="">
      <div><strong>شاشة القاضي المدني</strong><span>وزارة العدل والشؤون الإسلامية والأوقاف</span></div>
    </div>
    <nav aria-label="القائمة الرئيسية">${navigation.map(([key,text,sym])=>button('nav',text,sym,'nav-link',`data-key="${key}" ${(ui.area===key || key==='search' && ['cases','judgement'].includes(ui.area))?'aria-current="page"':''}`)).join('')}</nav>
    <div class="profile">
      <span class="demo">نموذج تجريبي</span>
      ${smallButton('notifications','الطلبات التي تنتظر قرارًا','bell',pendingCount()?'data-unread="true"':'')}
      <button class="user" data-action="profile"><span class="avatar">ح م</span>
        <span>القاضي ${Judge.judge}<small>الدائرة المدنية الثالثة</small></span>${icon('down')}
      </button>
    </div>
  </div>`;
}
const pendingCount=()=>cases.reduce((sum,c)=>sum+actionable(c),0);
function filtered() {
  const query=Judge.digits(ui.search).toLowerCase();
  const rows=cases.filter(c=>(!ui.status||c.status===ui.status) && (!ui.pending||actionable(c)) &&
    [c.title,c.number,c.reference,c.type,c.applicant,c.court,...c.people.map(p=>p.name)].join(' ').toLowerCase().includes(query));
  if(ui.sort==='new') rows.sort((a,b)=>b.filed.localeCompare(a.filed));
  if(ui.sort==='number') rows.sort((a,b)=>a.number.localeCompare(b.number));
  if(ui.sort==='session') rows.sort((a,b)=>(a.hearings[0]?.day||'z').localeCompare(b.hearings[0]?.day||'z'));
  return rows;
}
function registry() {
  $('#registry').innerHTML=`<div class="rail-top">
    <div class="row"><h2>سجل الدعاوى <span class="count">${cases.length}</span></h2>
      ${button('import','استيراد','inbox','link','title="استيراد من رفع دعوى"')}
    </div>
    <div class="search-row">
      <label class="search">${icon('search')}<input id="search" type="search" aria-label="بحث في سجل الدعاوى" value="${esc(ui.search)}" placeholder="رقم، موضوع أو طرف"></label>
      ${smallButton('filters','تصفية وترتيب الدعاوى','sliders',ui.status||ui.pending||ui.sort!=='default'?'aria-pressed="true"':'')}
    </div>
  </div><div id="results"></div>`;
  resultList();
}
function resultList() {
  const rows=filtered(),pages=Math.max(1,Math.ceil(rows.length/size));
  ui.page=Math.max(1,Math.min(ui.page,pages));
  const start=(ui.page-1)*size;
  const active=ui.pending||ui.status||ui.sort!=='default';
  $('#results').innerHTML=`${active?button('clear',esc([ui.status,ui.pending?'بانتظار قرار':'','مسح التصفية'].filter(Boolean).join(' · ')),'close','clear'):''}
    <div class="case-list">${rows.slice(start,start+size).map(c=>{
      const hearing=c.hearings[0];
      return `<button class="case" data-action="open" data-id="${esc(c.id)}" ${ui.selected===c.id?'aria-current="true"':''}>
        <span class="row"><strong>${number(c.number)}</strong>${caseStatus(c)}</span>
        <span class="case-name">${esc(c.title)}</span>
        <span class="row case-foot"><span>${icon('calendar')}${hearing?dateTag(hearing.day):'لم تُحدّد جلسة'}</span>
        <span>${icon('list')}${c.requests.length===1?'طلب واحد':c.requests.length===2?'طلبان':c.requests.length+' طلبات'}</span></span>
      </button>`;
    }).join('')||empty('لم نجد دعاوى مطابقة',button('clear','مسح البحث والتصفية','','link'))}</div>
    <div class="pager"><span role="status">${rows.length?number((start+1)+' – '+Math.min(rows.length,start+size))+' من '+rows.length+' دعاوى':'لا توجد نتائج'}</span>
      <div>${smallButton('prev','الصفحة السابقة','right',ui.page===1?'disabled':'')}
      <span>${ui.page}</span>${smallButton('next','الصفحة التالية','left',ui.page===pages?'disabled':'')}</div>
    </div>`;
}
function render() {
  header();
  const single=ui.area!=='cases';
  $('.workspace').classList.toggle('single',single);
  $('#registry').hidden=single;
  if(!single) registry();
  main();
}
function main() {
  const c=current();
  if(ui.area==='search') return showRegister();
  if(ui.area==='judgement') return showJudgement(c);
  if(ui.area!=='cases') {
    document.title=(ui.area==='sessions'?'جدول الجلسات':'سجل القرارات')+' | شاشة القاضي المدني';
    $('#main').innerHTML=agenda();
    return;
  }
  document.title='ملف الدعوى | '+c.number;
  const tabs=[['details','بيانات الدعوى','file'],['people','الأطراف','users'],['requests','الطلبات الفرعية','list',c.requests.length],
    ['documents','المرفقات','clip',c.documents.length],['sessions','الجلسات','calendar'],['history','القرارات','gavel']];
  const hearing=c.hearings[0];
  $('#main').innerHTML=`${caseBar(c)}<div class="mobile-tools">
    ${button('browse','سجل الدعاوى','folder') }${button('import','استيراد من رفع دعوى','inbox','link')}</div>
    <section class="case-panel panel">
      <div class="summary">
        <div class="reference">${icon('folder')} دعوى رقم ${number(c.number)}
          ${c.reference?`<span class="divider"></span><span>الرقم المرجعي ${number(c.reference)}</span>`:''}</div>
        <div class="case-title"><h1>${esc(c.title)}</h1>${caseStatus(c)}</div>
        <div class="metadata">
          <span>${icon('court')}${esc([c.court,c.room].filter(Boolean).join(' – ')||'المحكمة غير محددة')}</span>
          <span>${icon('calendar')}${hearing?'الجلسة القادمة '+dateTag(hearing.day):'لم تُحدّد جلسة'}</span>
          ${hearing?`<span>${icon('clock')}${number(hearing.time)}</span>`:''}
        </div>
      </div>
      <nav class="tabs" aria-label="أقسام ملف الدعوى">${tabs.map(([key,text,sym,count])=>
        button('tab',text+(count?` <span class="count">${count}</span>`:''),sym,'tab',`data-key="${key}" ${ui.tab===key?'aria-current="page"':''}`)).join('')}</nav>
    </section>
    <section class="panel content">${ui.tab==='requests'?requests(c):detail(c)}</section>`;
  const tabsBar=$('.tabs');
  if(tabsBar.scrollWidth>tabsBar.clientWidth) {
    const target=tabsBar.querySelector('[aria-current]');
    tabsBar.scrollLeft+=target.getBoundingClientRect().left-tabsBar.getBoundingClientRect().left-(tabsBar.clientWidth-target.offsetWidth)/2;
  }
}
function requests(c) {
  const locked=requestsLocked(c),labels=locked?{...statusLabels,waiting:'دون قرار'}:statusLabels;
  const rows=c.requests.map((r,i)=>({r,i,d:findDecision(c,r)})).filter(({d})=>!ui.filter||bucket(d)===ui.filter);
  const monetary=rows.some(x=>x.r.amount!==null);
  return `<div class="section-top">
    <div><h2>الطلبات الفرعية</h2><p>مقدّمة من ${esc(c.applicant)} <span class="dot">•</span> ${dateTag(c.submitted)}</p></div>
    <div class="tools">
      <label class="select-wrap">${icon('sliders')}<select id="filter" aria-label="حالة الطلب">${choices([['','جميع الحالات'],...Object.entries(labels)],ui.filter)}</select>${icon('down')}</label>
      ${smallButton('print','طباعة الطلبات','print')}
    </div></div>
    ${!rows.length?empty('لا توجد طلبات بهذه الحالة',button('all','عرض جميع الطلبات','','link')):`
    <table class="requests">
      <thead><tr><th scope="col">#</th><th scope="col">موضوع الطلب</th><th scope="col">المبلغ المطلوب <small>(د.ب)</small></th>
      <th scope="col">المبلغ المقبول <small>(د.ب)</small></th><th scope="col">الحالة</th><th scope="col">الإجراء</th></tr></thead>
      <tbody>${rows.map(({r,i,d})=>`<tr>
        <td class="seq">${String(i+1).padStart(2,'0')}</td>
        <th scope="row"><button data-action="request" data-i="${i}" class="subject">${esc(r.name)}</button>
        <span class="subtext" title="${esc(r.reason)}">${esc(r.reason)}</span></th>
        <td data-label="المطلوب (د.ب)">${r.amount===null?'غير مالي':money(r.amount)}</td>
        <td data-label="المقبول (د.ب)" class="${d?.accepted?'positive':''}">${money(d?.accepted)}</td>
        <td class="state">${!d&&locked?'<span class="badge waiting">دون قرار</span>':badge(d)}</td>
        <td class="action">${button('request',d?'عرض القرار':locked?'عرض الطلب':'اتخاذ قرار',d||locked?'eye':'gavel',d||locked?'btn':'btn primary',`data-i="${i}" aria-label="${d?'عرض القرار':locked?'عرض الطلب':'اتخاذ قرار'} للطلب ${i+1}، ${esc(r.name)}"`)}</td>
      </tr>`).join('')}</tbody>
      ${monetary?`<tfoot><tr><td></td><th scope="row">${ui.filter?'إجمالي المعروض':'الإجمالي'} <small>(د.ب)</small></th>
        <td data-label="المطلوب">${money(Judge.total(rows.map(x=>x.r),'amount'))}</td>
        <td data-label="المقبول" class="positive">${money(Judge.total(rows.map(x=>x.d||{}),'accepted'))}</td>
        <td colspan="2"></td></tr></tfoot>`:''}
    </table>`}
    <div class="progress-line">
      <span><span class="meter" aria-hidden="true">${c.requests.map(r=>`<i class="${findDecision(c,r)?'done':''}"></i>`).join('')}</span>
      تم البت في ${c.requests.length-pending(c)} من ${c.requests.length}</span>
      ${button('source','المصدر · '+esc(c.source),'inbox','link')}
    </div>`;
}
function decisionDetails(d) {
  return fields([['القرار',Judge.modes[d.mode]],['المبلغ المطلوب',bd(d.requested)],['المبلغ المقبول',d.accepted?bd(d.accepted):'—'],
    ['صاحب القرار','القاضي '+esc(d.judge)],['تاريخ الاعتماد بتوقيت البحرين',number(stamp(d.at))],['السبب',esc(d.reason)]]);
}
function detail(c) {
  const info=[
    ['رقم الدعوى',number(c.number)],['الرقم المرجعي',c.reference?number(c.reference):'غير متاح'],['تاريخ القيد',dateTag(c.filed)],
    ['نوع الدعوى',esc(c.type)],['المحكمة',esc(c.court)],['الدائرة',esc(c.room)],['مقدم الطلب',esc(c.applicant)],['الصفة',esc(c.role)],
    ['مصدر البيانات',c.id.startsWith('demo/')?'مثال محلي يحاكي رفع دعوى':'نسخة مستوردة من رفع دعوى']
  ];
  const history=decisions.filter(d=>d.caseId===c.id).sort((a,b)=>b.at.localeCompare(a.at));
  const sections={
    details:['بيانات الدعوى',fields(info)],
    people:['أطراف الدعوى',c.people.map(p=>item('users',esc(p.name),esc(p.role))).join('')||empty('لم ترد بيانات الأطراف')],
    documents:['مرفقات الدعوى',c.documents.map((file,i)=>item('file',esc(file.name),file.body?'مستند تجريبي':'اسم المرفق من المصدر فقط',
      file.body?button('document','معاينة','eye','btn',`data-i="${i}"`):'')).join('')||empty('لا توجد مرفقات')],
    sessions:['الجلسات',c.hearings.map(h=>item('calendar',dateTag(h.day)+' • '+number(h.time),esc(h.kind)+' · '+esc(h.place))).join('')||empty('لم يرد موعد جلسة')],
    history:['الأحكام وقرارات الطلبات',judgementRow(c)+history.map(d=>{
      const i=c.requests.findIndex(r=>r.id===d.requestId);
      return item('gavel',esc(c.requests[i].name)+' '+badge(d),Judge.modes[d.mode]+' · '+number(stamp(d.at)),button('request','عرض القرار','eye','btn',`data-i="${i}"`));
    }).join('')||empty('لا توجد قرارات معتمدة',button('tab','مراجعة الطلبات','list','link','data-key="requests"'))]
  };
  const [title,body]=sections[ui.tab];
  return `<div class="section-top"><h2>${title}</h2>${smallButton('print','طباعة','print')}</div><div class="detail">${body}</div>`;
}
function item(sym,title,hint,action='') {
  return `<div class="item"><div class="tile">${icon(sym)}</div><div><strong>${title}</strong><small>${hint}</small></div>${action}</div>`;
}
function judgementDate(j) {return j.issuedAt||j.readyAt||j.savedAt;}
function judgementRow(c) {
  const j=c.step.judgement;
  return j?item('gavel',number(c.number)+' · '+optionsByRoute[c.route][j.mode],phases[j.stage]+' · '+number(stamp(judgementDate(j))),
    button('work','عرض الحكم','eye','btn',`data-id="${esc(c.id)}"`)):'';
}
function agenda() {
  const sessions=ui.area==='sessions';
  const events=sessions?cases.flatMap(c=>c.hearings.map(h=>({c,h}))).sort((a,b)=>(a.h.day+a.h.time).localeCompare(b.h.day+b.h.time)):
    [...decisions.map(d=>({d,c:cases.find(c=>c.id===d.caseId),at:d.at})),
     ...cases.filter(c=>c.step.judgement).map(c=>({c,at:judgementDate(c.step.judgement)}))].sort((a,b)=>b.at.localeCompare(a.at));
  return `<section class="panel content"><div class="section-top"><h1>${sessions?'جدول الجلسات':'سجل القرارات'}</h1>${smallButton('print','طباعة','print')}</div>
    <div class="detail">${events.map(({c,h,d})=>{
      if(!d&&!h)return judgementRow(c);
      const r=d&&c.requests.find(x=>x.id===d.requestId);
      return item(h?'calendar':'gavel',number(c.number)+' · '+esc(h?c.title:r.name)+(d?' '+badge(d):''),
        h?dateTag(h.day)+' · '+number(h.time)+' · '+esc(h.place):number(stamp(d.at))+' · '+Judge.modes[d.mode]+(d.accepted?' · '+bd(d.accepted):''),
        button('open',h?'فتح الجلسة':'عرض القرار','eye','btn',`data-id="${esc(c.id)}" data-tab="${h?'sessions':'history'}" ${d?'data-i="'+c.requests.indexOf(r)+'"':''}`));
    }).join('')||empty('لا توجد بيانات')}</div></section>`;
}
