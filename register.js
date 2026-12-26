'use strict';
const books={incoming:'وارد / محجوزة للحكم',ongoing:'الدعاوى الجارية'};
const sourceLabels={R:'غير صالحة للحكم إلكترونيًا',N:'حكم غير نهائي'};
const workflowNames={civil:'إيداع مسودة الحكم',correction:'تصحيح الخطأ المادي',cassation:'قرار التمييز'};
const queueNames={memo:'المذكرات الواردة',extend:'اعتماد تمديد المواعيد',minutes:'اعتماد المحاضر الإلكترونية'};
const roomLabels=['الدائرة الثالثة','الدائرة الثانية'];
const judgeLabels=[Judge.judge,'سارة يوسف'];
const extras=[
  {inbox:['طلب اطلاع على ملف الدعوى'],memo:'مذكرة جوابية من المدعى عليه',minutes:'محضر جلسة تقديم المستندات',expert:true},
  {reserved:true,online:true,extend:'طلب تمديد مهلة تقديم الرد',judge:1,room:1},
  {ongoing:'N',reason:'ورود تقرير الخبير',expert:true,previous:'2026-12-10',online:true},
  {route:'correction',serial:'CR-106',reserved:true,inbox:['طلب تصحيح خطأ مادي'],originals:[
    ['D-341','2026-12-08','حكم في الدعوى','ورد اسم العقار في منطوق الحكم التجريبي بالوصف القديم.'],
    ['D-306','2026-12-02','قرار تمهيدي','تكليف الطرف بتقديم نسخة من سند الحيازة.']]},
  {ongoing:'R',previous:'2026-12-09',reason:'تقديم مستندات',judge:1,room:1,minutes:'محضر معاينة المستندات'},
  {route:'cassation',court:'محكمة التمييز',number:'03/2026/01920/4',title:'طعن بالتمييز في دعوى تعويض',type:'تمييز مدني',
    related:['02/2026/01124/2','01/2026/00838/9'],exam:'ورد رأي الفحص التجريبي مرفقًا بملف الطعن.',online:true},
  {ongoing:'N',previous:'2026-12-14',reason:'الرد على المذكرات',memo:'مذكرة رد على مستندات الخصم'},
  {reserved:true,judge:1,room:1,online:true}
];
function enrichCase(record) {
  const i=examples.cases.indexOf(record);
  const meta=extras[i]||{},step=local.steps?.find(x=>x.id===record.id)||{id:record.id,revision:0,events:[]};
  const c={...record,meta,step,route:meta.route||'civil',assigned:i<0?'':judgeLabels[meta.judge||0],
    room:i<0?record.room:roomLabels[meta.room||0],court:meta.court||record.court,title:meta.title||record.title,
    type:meta.type||record.type,number:meta.number||record.number,session:i<0?'':meta.online?'مرئية':'حضورية',
    hearings:record.hearings.map(h=>({...h,kind:meta.online?'جلسة مرئية':h.kind}))};
  if(step.hearing) c.hearings=[step.hearing];
  c.ongoing=step.ongoing??meta.ongoing;
  c.book=c.ongoing?'ongoing':'incoming';
  c.status=step.judgement?.stage==='issued'?'صدر الحكم':c.ongoing?'جارية':step.reserved||meta.reserved?'محجوزة للحكم':'وارد';
  return c;
}
async function saveStep(c,changes,description) {
  if(saving) return;
  saving=true;
  try {
    const next={...c.step,...changes,revision:c.step.revision+1,events:[{description,at:new Date().toISOString()},...c.step.events]};
    // Recheck every request, including seeded decisions, in the same transaction as each stage.
    if(changes.judgement && pending(c))throw Error('اعتمد قرارًا لكل طلب فرعي قبل متابعة الحكم.');
    const expected=changes.judgement?c.requests.map(r=>[r.id,Judge.revision(lastRecord(c,r))]):[];
    if(!temporary) await storage.change(next,expected);
    local.steps=[...(local.steps||[]).filter(x=>x.id!==c.id),next];
    if(modal.open)modal.close();
    merge();render();channel?.postMessage('change');toast(description+' · محاكاة محلية');
  } finally {saving=false;}
}
const defaults=()=>({q:'',room:'',judge:'',status:'',session:'',start:'',end:'',hearingFrom:'',hearingTo:'',reason:'',source:'',correction:false,sort:'hearing',page:1,advanced:false});
const registryState={book:'incoming',incoming:defaults(),ongoing:defaults()};
const searchState=()=>registryState[registryState.book];
const inBook=()=>cases.filter(c=>c.book===registryState.book);
function selectedRows() {
  const v=searchState(),q=Judge.digits(v.q).toLowerCase().replace(/[\/\s-]/g,'');
  const inRange=(day,a,b)=>(!a||day>=a)&&(!b||day<=b);
  return inBook().filter(c=>{
    const day=c.ongoing?c.step.previous||c.meta.previous:c.hearings[0]?.day;
    return (!v.room||v.room===[c.court,c.room].filter(Boolean).join(' – ')) && (!v.judge||v.judge===c.assigned)
      && (!v.status||v.status===c.status) && (!v.session||v.session===c.session)
      && (!v.source||v.source===c.ongoing) && (!v.reason||v.reason===(c.step.reason||c.meta.reason))
      && (!v.correction||c.route==='correction') && inRange(c.filed,v.start,v.end) && inRange(day,v.hearingFrom,v.hearingTo)
      && [c.title,c.number,c.reference,c.type,c.applicant,...c.people.map(p=>p.name)].some(x=>x&&x.toLowerCase().replace(/[\/\s-]/g,'').includes(q));
  }).sort((a,b)=>v.sort==='new'?b.filed.localeCompare(a.filed):v.sort==='number'?a.number.localeCompare(b.number):
    (a.hearings[0]?.day||'z').localeCompare(b.hearings[0]?.day||'z'));
}
const gotoBook=()=>button('home','سجل الدعاوى','right','link');
function caseBar(c) {
  return `<div class="casebar">${gotoBook()}<div>
    ${button('inbox','الطلبات الواردة ('+(c.meta.inbox?.length||0)+')','inbox','btn')}
    ${button('work',c.step.judgement?'عرض الحكم':workflowNames[c.route],'gavel','btn primary')}
    ${button('operations','إجراءات','list','btn')}</div></div>`;
}
function showRegister() {
  document.title='سجل الدعاوى | شاشة القاضي المدني';
  const v=searchState(),ongoing=registryState.book==='ongoing';
  const pick=(key,label,items)=>`<label>${label}<select name="${key}">${choices([['','الكل'],...items],v[key])}</select></label>`;
  const unique=fn=>Array.from(new Set(inBook().map(fn).filter(Boolean))).map(x=>[x,x]);
  const day=(key,label)=>`<label>${label}<input type="date" name="${key}" value="${v[key]}"></label>`;
  $('#main').innerHTML=`<section class="panel finder">
    <div class="desk-heading">
      <h1>سجل دعاوى القاضي</h1>
      <img class="desk-art" src="courtroom.svg" width="430" height="184" alt="">
      <div class="queues">${Object.entries(queueNames).map(([key,title])=>button('queue',title+' <span class="count">'+cases.filter(c=>c.meta[key]).length+'</span>',key==='memo'?'file':key==='extend'?'clock':'approved','link',`data-key="${key}"`)).join('')}</div>
    </div>
    <nav class="books" aria-label="سجلات القاضي">${Object.entries(books).map(([key,title])=>button('book',title+' <span class="count">'+cases.filter(c=>c.book===key).length+'</span>',key==='incoming'?'inbox':'folder','tab',`data-key="${key}" ${registryState.book===key?'aria-current="page"':''}`)).join('')}</nav>
    <form id="finder" role="search" aria-label="البحث في الدعاوى">
      <div class="criteria">
        <label>رقم القضية أو موضوعها<input name="q" type="search" value="${esc(v.q)}" placeholder="01/2026/01842/5" autocomplete="off"></label>
        ${pick('room','المحكمة والدائرة',unique(c=>[c.court,c.room].filter(Boolean).join(' – ')))}
        ${pick('judge','القاضي',unique(c=>c.assigned))}
        ${pick('status','الحالة',unique(c=>c.status))}
        ${pick('session','نوع الجلسة',[['حضورية','حضورية'],['مرئية','مرئية']])}
      </div>
      <div id="advanced" class="criteria dates" ${v.advanced?'':'hidden'}>
        ${day('start','تاريخ التسجيل من')}${day('end','تاريخ التسجيل إلى')}
        ${day('hearingFrom',ongoing?'الجلسة السابقة من':'تاريخ الجلسة من')}${day('hearingTo','تاريخ الجلسة إلى')}
        ${ongoing?pick('source','مصدر الدعوى',Object.entries(sourceLabels))+pick('reason','سبب التأجيل',unique(c=>c.step.reason||c.meta.reason)):
          `<label class="check"><input name="correction" type="checkbox" ${v.correction?'checked':''}> تصحيح الخطأ المادي فقط</label>`}
      </div>
      <div class="row form-end"><div>${button('advanced',v.advanced?'إخفاء المرشحات':'بحث متقدم','sliders','link',`aria-controls="advanced" aria-expanded="${v.advanced}"`)}
      <span id="findError" role="alert"></span></div>
      <div>${button('resetFinder','مسح الحقول','','link')}<button class="btn primary" type="submit">${icon('search')}عرض النتائج</button></div></div>
    </form></section>
    <section class="panel content docket"><div class="section-top">
    <h2>الدعاوى <span class="count" id="hits" role="status"></span></h2>
    <div class="tools">${button('import','استيراد من رفع دعوى','inbox','link')}
      <label class="select-wrap">${icon('list')}<select id="order" aria-label="ترتيب النتائج">${choices([['hearing','أقرب جلسة'],['new','الأحدث قيدًا'],['number','رقم القضية']],v.sort)}</select>${icon('down')}</label>
      ${smallButton('print','طباعة النتائج','print')}</div></div><div id="docketRows"></div></section>`;
  $('#finder').onsubmit=e=>{e.preventDefault();findCases();};
  $('#order').onchange=e=>{v.sort=e.target.value;v.page=1;drawRows();};
  drawRows();
}
function findCases() {
  const f=$('#finder'),v=searchState(),data=Object.fromEntries(new FormData(f));
  for(const [a,b] of [['start','end'],['hearingFrom','hearingTo']]) {
    if(data[a]&&data[b]&&data[a]>data[b]) {
      $('#findError').textContent='تاريخ البداية بعد تاريخ النهاية.';
      $('#advanced').hidden=false;f.elements[b].focus();return;
    }
  }
  $('#findError').textContent='';
  Object.assign(v,data,{q:data.q.trim(),page:1,correction:!!data.correction});drawRows();
}
const recordButton=(c,tab,label,style='link',sym='')=>button('open',label,sym,style,`data-id="${esc(c.id)}" data-tab="${tab}"`);
function drawRows() {
  const rows=selectedRows(),v=searchState(),last=Math.max(1,Math.ceil(rows.length/5)),ongoing=registryState.book==='ongoing';
  v.page=Math.min(last,Math.max(1,v.page));
  const start=(v.page-1)*5;
  $('#hits').textContent=rows.length;
  $('#docketRows').innerHTML=!rows.length?empty('لم نجد دعاوى بهذه المعايير',button('resetFinder','مسح الحقول','','link')):`
    <table class="ledger"><thead><tr><th>رقم القضية وتاريخ التسجيل</th><th>موضوع الدعوى</th><th>القاضي والدائرة</th>
    <th>${ongoing?'الجلسة السابقة والقادمة':'الجلسة ونوعها'}</th><th>${ongoing?'المصدر وسبب التأجيل':'الحالة'}</th><th>الطلبات الفرعية</th><th>الإجراءات</th></tr></thead>
    <tbody>${rows.slice(start,start+5).map(c=>{
      const h=c.hearings[0],attrs=`data-id="${esc(c.id)}"`;
      return `<tr>
      <td>${recordButton(c,'details',number(c.number))}<small>${dateTag(c.filed)}</small></td>
      <td>${recordButton(c,'details',esc(c.title),'subject')}<small>${esc(c.type)}${c.route==='correction'?' · تصحيح خطأ مادي':''}</small></td>
      <td>${esc(c.assigned||'غير مسندة')}<small>${esc(c.room||'—')}</small></td>
      <td>${ongoing?'السابقة '+(c.step.previous||c.meta.previous?dateTag(c.step.previous||c.meta.previous):'—'):h?dateTag(h.day):'غير محددة'}
      <small>${ongoing?'القادمة '+(h?dateTag(h.day):'—'):esc(c.session||'—')+(h?' · '+number(h.time):'')}</small></td>
      <td>${ongoing?sourceLabels[c.ongoing]+`<small>${esc(c.step.reason||c.meta.reason)}</small>`:caseStatus(c)}</td>
      <td>${recordButton(c,'requests',c.requests.length===1?'طلب واحد':c.requests.length===2?'طلبان':c.requests.length+' طلبات','link','list')}
      <small>${remainingLabel(c)}</small></td>
      <td><div class="route-actions">${button('work',c.step.judgement?'عرض الحكم':c.route==='correction'?'التصحيح':c.route==='cassation'?'التمييز':'الحكم','gavel','btn primary',attrs)}
      ${smallButton('operations','إجراءات القضية '+esc(c.number),'sliders',attrs)}</div></td></tr>`;
    }).join('')}</tbody></table>
    <div class="pager"><span>${number((start+1)+' – '+Math.min(rows.length,start+5))} من ${rows.length}</span><div>
    ${smallButton('pageBack','الصفحة السابقة','right',v.page===1?'disabled':'')}<span>${v.page}</span>${smallButton('pageNext','الصفحة التالية','left',v.page===last?'disabled':'')}</div></div>`;
}
function operations(c) {
  const state=c.step,labels=[['caseFile','إلى القضية','folder'],['requestsFile','طلبات رفع الدعوى','list'],['inbox','الطلبات الواردة ('+(c.meta.inbox||[]).length+')','inbox'],
    ['work',workflowNames[c.route],'gavel'],['docs','ملف الدعوى والمرفقات','clip'],['people','الأطراف والتواصل','users'],
    ['notes','ملاحظات القاضي','edit'],['pauseDocs',state.stop?'إعادة تداول المذكرات':'إيقاف تقديم المذكرات','file'],['appointments','المواعيد والجلسات','calendar'],
    ['referral','إحالة الدعوى','right'],['notice','الإعلانات','bell'],['trail','سجل الإجراءات','history']];
  if(!state.judgement && c.route!=='correction' && c.assigned) {
    labels.push(['reserve','حجز الدعوى للحكم','calendar']);
    if(!c.ongoing) labels.push(['remove','غير صالحة للحكم','clock']);
  }
  if(c.meta.expert) labels.push(['expert','تقرير الخبير وتقييمه','file']);
  if(c.meta.related) labels.push(['related','القضايا المرتبطة','folder']);
  show('إجراءات القضية',`<div class="row"><strong>${esc(c.title)}</strong>${number(c.number)}</div>
    <div class="action-grid">${labels.map(([id,name,sym])=>button(id,name,sym,'btn')).join('')}</div>`,'',true);
}
function stepForm(mode) {
  const c=current();
  const spec={
    notes:['ملاحظات القاضي','ملاحظة جديدة','حفظ الملاحظة'],pauseDocs:['تداول المذكرات','تاريخ إيقاف الخدمة','حفظ'],
    reserve:['حجز الدعوى للحكم','تاريخ الجلسة','حفظ موعد الحجز'],remove:['غير صالحة للحكم','تاريخ الجلسة','تسجيل الجلسة'],
    referral:['إحالة الدعوى','ملاحظات الإحالة','تسجيل الإحالة التجريبية'],expert:['تقييم الخبير','ملاحظات على التقرير','حفظ التقييم']
  }[mode];
  const dated=['reserve','remove','pauseDocs'].includes(mode);
  const extra=mode==='notes'?(c.step.notes||[]).map(n=>item('edit',esc(n.text),number(stamp(n.at)))).join(''):
    mode==='referral'?'<label class="input">قرار الإحالة<select id="transfer"><option value="">اختر قرارًا</option><option>إحالة إلى دائرة أخرى · مثال</option></select></label>':
    mode==='expert'?'<p>تقرير تجريبي لمعاينة الأضرار وتقديرها. أُعدّ للعرض فقط.</p>'+(c.step.evaluation?'<p>آخر تقييم · '+esc(c.step.evaluation)+'</p>':''):
    mode==='remove'?'<p>تنتقل الدعوى إلى سجل الدعاوى الجارية مع الاحتفاظ بالملف.</p>':'';
  show(spec[0],`<p>${number(c.number)} · ${esc(c.title)}</p>${extra}
    <label class="input">${spec[1]}${dated?'<input type="date" id="stepValue">':'<textarea rows="3" maxlength="1000" id="stepValue"></textarea>'}</label>
    ${dated && mode!=='pauseDocs'?'<label class="input">وقت الجلسة<input type="time" id="stepTime" value="09:00"></label>':''}
    <p class="note">للتجربة المحلية فقط. لا يغيّر هذا الإجراء سجل المحكمة أو مواعيدها.</p>`,button('stepSave',spec[2],'check','btn primary',`data-mode="${mode}"`)+cancel());
}
function saveForm(mode) {
  const c=current(),s=c.step,value=$('#stepValue').value.trim(),time=$('#stepTime')?.value;
  if(!value) return error('أكمل الحقل المطلوب.','#stepValue');
  if(mode==='notes') return saveStep(c,{notes:[{text:value,at:new Date().toISOString()},...(s.notes||[])]},'حُفظت ملاحظة القاضي');
  if(mode==='expert') return saveStep(c,{evaluation:value},'حُفظ تقييم الخبير');
  if(mode==='referral') {
    if(!$('#transfer').value)return error('اختر قرار الإحالة.','#transfer');
    return saveStep(c,{referral:value},'سُجلت الإحالة التجريبية');
  }
  if(value<c.filed) return error('التاريخ يسبق قيد الدعوى.','#stepValue');
  if(mode==='pauseDocs')return saveStep(c,{stop:value},'تاريخ الإيقاف '+dateText(value));
  if(!time)return error('أدخل وقت الجلسة.','#stepTime');
  if(c.step.judgement || !c.assigned || c.route==='correction') return error('لا يمكن تعديل الحجز في هذه المرحلة.');
  const removed=mode==='remove';
  return saveStep(c,{hearing:{day:value,time,kind:'جلسة '+c.session,place:c.room},previous:c.hearings[0]?.day,reason:removed?'غير صالحة للحكم':'',
    ongoing:removed?'R':'',reserved:!removed},removed?'نُقلت الدعوى إلى الدعاوى الجارية':'حُجزت الدعوى للحكم');
}
const registerActions={
  home:()=>{modal.close();ui.area='search';render();window.scrollTo(0,0);},
  book:b=>{registryState.book=b.dataset.key;showRegister();},
  advanced:b=>{
    const v=searchState();v.advanced=!v.advanced;$('#advanced').hidden=!v.advanced;
    b.setAttribute('aria-expanded',String(v.advanced));b.lastChild.textContent=v.advanced?'إخفاء المرشحات':'بحث متقدم';
  },
  resetFinder:()=>{registryState[registryState.book]=defaults();showRegister();},
  pageBack:()=>{searchState().page--;drawRows();},pageNext:()=>{searchState().page++;drawRows();},
  operations:b=>{ui.selected=b.dataset.id||ui.selected;operations(current());},
  caseFile:()=>openCase(ui.selected,'details'),requestsFile:()=>openCase(ui.selected),
  docs:()=>openCase(ui.selected,'documents'),people:()=>openCase(ui.selected,'people'),
  appointments:()=>openCase(ui.selected,'sessions'),
  queue:b=>{
    const key=b.dataset.key;
    show(queueNames[key],cases.filter(c=>c.meta[key]).map(c=>item('file',esc(c.meta[key]),number(c.number),recordButton(c,'details','فتح الملف','btn'))).join('')+
      '<p class="note">معاينة تجريبية. يتطلب الاعتماد نموذج الخدمة المرتبط.</p>','',true);
  },
  inbox:()=>show('الطلبات الواردة',(current().meta.inbox||[]).map(q=>item('inbox',q,number(current().number))).join('')||empty('لا توجد طلبات واردة لهذه الدعوى'),button(ui.area==='judgement'?'jumpRequests':'requestsFile','عرض طلبات رفع الدعوى','list','btn primary')),
  related:()=>show('القضايا المرتبطة بالطعن',fields([['الطعن',number(current().number)],['الاستئناف',number(current().meta.related[0])],['الدعوى الأصلية',number(current().meta.related[1])]])),
  notice:()=>show('الإعلانات',empty('لا توجد إعلانات في بيانات العرض')),
  trail:()=>show('سجل الإجراءات',current().step.events.map(e=>item('history',esc(e.description),number(stamp(e.at)))).join('')||empty('لا توجد إجراءات على الملف'),button('open','قرارات الطلبات الفرعية','list','btn',`data-id="${esc(ui.selected)}" data-tab="history"`)),
  notes:()=>stepForm('notes'),expert:()=>stepForm('expert'),referral:()=>stepForm('referral'),remove:()=>stepForm('remove'),reserve:()=>stepForm('reserve'),
  pauseDocs:()=>current().step.stop?show('إعادة تداول المذكرات','تاريخ الإيقاف '+dateTag(current().step.stop),button('resume','إعادة التداول','check','btn primary')+cancel()):stepForm('pauseDocs'),
  resume:()=>saveStep(current(),{stop:null},'أُعيد تداول المذكرات'),stepSave:b=>saveForm(b.dataset.mode)
};
