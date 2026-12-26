'use strict';
function show(title,body,actions='',wide=false) {
  restoreRail();
  modal.className=wide?'wide':'';
  modal.innerHTML=`<div class="modal-title"><h2 id="modalTitle">${title}</h2>${smallButton('close','إغلاق','close')}</div>
    <div class="modal-body">${body}<p id="error" role="alert"></p></div>
    ${actions?`<div class="modal-actions">${actions}</div>`:''}`;
  if(!modal.open) modal.showModal();
  modal.scrollTop=0;
  $('.modal-title button').focus({preventScroll:true});
}
function error(message,selector) {
  $('#error').textContent=message;
  modal.querySelectorAll('[aria-invalid]').forEach(el=>el.removeAttribute('aria-invalid'));
  if(selector) {
    $(selector).setAttribute('aria-invalid','true');
    $(selector).focus();
  } else $('#error').scrollIntoView({block:'nearest'});
}
const cancel=()=>button('close','إلغاء');
function openRequest(i) {
  const c=current(),r=c.requests[i],d=findDecision(c,r);
  if(!d){
    startEditor({dataset:{id:c.id}});
    focusRequest(i);
    return;
  }
  const description=`<div class="request-head">
    <div class="row"><span>دعوى ${number(c.number)} · طلب ${i+1}</span>${badge(d)}</div>
    <h3>${esc(r.name)}</h3>${requestInfo(c,r)}
  </div>`;
  show('تفاصيل القرار',description+decisionDetails(d)+decisionTrail(d),
    (requestsLocked(c)?'':button('manageRequest','مراجعة القرار في المسودة','edit','btn primary',`data-i="${i}"`))+button('close','إغلاق'),true);
}
function openCase(id,tab='requests',index) {
  if(modal.open) modal.close();
  Object.assign(ui,{selected:id,area:'cases',tab,filter:''});
  if(!filtered().some(c=>c.id===id)) resetFilters();
  ui.page=Math.floor(filtered().findIndex(c=>c.id===id)/size)+1;
  render();
  if(index!=null) openRequest(Number(index));
  else {window.scrollTo(0,0);$('#main').focus({preventScroll:true});}
}
function resetFilters() {
  Object.assign(ui,{status:'',pending:false,search:'',sort:'default',page:1});
}
function filters() {
  const statuses=[...new Set(cases.map(c=>c.status))];
  show('تصفية وترتيب الدعاوى',`<label class="input">حالة الدعوى<select id="caseFilter">
    ${choices([['','جميع الحالات'],...statuses.map(x=>[x,x])],ui.status)}</select></label>
    <label class="input">ترتيب حسب<select id="sort">${choices([['default','ترتيب السجل'],['new','الأحدث قيدًا'],['session','أقرب جلسة'],['number','رقم الدعوى']],ui.sort)}</select></label>
    <label class="check"><input type="checkbox" id="pending" ${ui.pending?'checked':''}> الدعاوى التي تنتظر قرارًا فقط</label>`,
    button('apply','تطبيق التصفية','check','btn primary')+button('clear','مسح التصفية'));
}
function drawer() {
  show('اختيار دعوى','<div id="drawer"></div>','',true);
  $('#drawer').append($('#registry'));
  $('#registry').hidden=false;
  $('#search').focus();
}
function restoreRail() {
  if($('#drawer #registry')) $('.workspace').prepend($('#registry'));
}
modal.addEventListener('close',()=>{if(!modal.open) restoreRail();});
function importer() {
  imports=[];
  show('استيراد من رفع دعوى',`<p>اختر دعوى تجريبية مسجّلة لنسخ طلباتها الفرعية إلى سجل القاضي. استخدم بيانات مصطنعة فقط.</p>
    <div class="import-options">${button('lookup','البحث في هذا المتصفح','search','btn primary')}
    ${button('choose','فتح ملف JSON','folder')}<input type="file" id="upload" accept=".json,application/json" hidden></div>
    <div id="found" role="status"></div>
    <p class="muted">افتح النموذجين في المتصفح نفسه، من الموقع نفسه أو من ملفين محليين إذا كان متصفحك يدعم ذلك. عند اختلاف الموقع استخدم ملفًا مطابقًا للمثال.</p>
    <a class="link" href="examples/registered.json" download>${icon('download')} تنزيل مثال لدعوى مسجّلة</a>
    <p class="note">${icon('info')}النسخة مستقلة. لا تُرسل القرارات إلى «رفع دعوى»، ولا تُنسخ مستندات الأطراف أو أرقام هوياتهم.</p>`,'',true);
}
function listImports(list) {
  imports=list;
  $('#found').innerHTML=list.map((c,i)=>c.error?`<p>${esc(c.error)}</p>`:
    item('folder',number(c.number)+' · '+esc(c.title),'عدد الطلبات '+c.requests.length,
    cases.some(x=>x.id===c.id)?button('open','عرض الدعوى','eye','btn',`data-id="${esc(c.id)}"`):
      button('add','استيراد','inbox','btn',`data-i="${i}"`))).join('')||'<p>لم نجد دعاوى مسجّلة لها طلبات فرعية هنا. يمكنك فتح ملف المثال.</p>';
}
async function saveImport(c) {
  if(saving || !c) return;
  saving=true;
  try {
    if(cases.some(x=>x.id===c.id)) throw Error('سبق استيراد هذه الدعوى.');
    if(!temporary) await storage.addCase(c);
    local.cases.push(c);
    merge();channel?.postMessage('case');resetFilters();openCase(c.id);
    toast('تم استيراد الدعوى مع '+c.requests.length+' من الطلبات الفرعية.');
  } finally {saving=false;}
}
function guide() {
  show('دليل الاستخدام',`<ol>
    <li>ابحث في الوارد والمحجوزة للحكم أو الدعاوى الجارية. يعرض البحث المتقدم تواريخ الجلسات ومرشحات السجل المختار.</li>
    <li>اختر «الحكم» أو «التصحيح» أو «التمييز» في صف القضية. في التصحيح اختر الحكم الأصلي، وفي الحكم غير النهائي حدد الجلسة الجديدة.</li>
    <li>ابدأ بالطلبات الفرعية. اختر قرارًا لكل طلب، ثم اضغط «مراجعة القرار» و«اعتماد القرار». يوضح شريط التقدم عدد القرارات المعتمدة.</li>
    <li>بعد اعتماد آخر طلب، اضغط «الانتقال إلى الحكم». راجع نوع القرار والمنطوق قبل الحفظ. في الحكم المدني يُختار «قبول جزئي» عند تعديل أي مبلغ أو قبول بعض الطلبات ورفض الباقي.</li>
    <li>يمكنك تغيير نوع القرار حتى النطق. يبقى اختيارك اليدوي محفوظًا مع المسودة إلى أن تختار العودة إلى الاختيار التلقائي.</li>
    <li>إذا تغيّر قرار بعد تحرير المنطوق، قارن صياغتك بالنص المقترح واختر ما تريد حفظه. بعد أي تعديل في مرحلة المداولة، احفظ التعديل وأعد تأكيد الجاهزية.</li>
    <li>للطلب المالي يمكنك قبول المبلغ المطلوب أو إدخال مبلغ آخر بالدينار البحريني، حتى ثلاثة أرقام بعد الفاصلة.</li>
    <li>اكتب سبب التعديل أو الرفض، ثم راجع القرار قبل اعتماده. يحتفظ النموذج بالمبلغ الأصلي والقرار لكل طلب على حدة.</li>
    <li>قبل صدور الحكم النهائي، اختر «تعديل القرار» لتغيير القبول أو الرفض أو المبلغ أو السبب، أو «إلغاء القرار» لإعادة الطلب إلى قيد المراجعة. يعرض سجل التعديلات القرارات السابقة.</li>
    <li>لفحص طلبات جديدة، افتح «استيراد» واختر سجلًا من «رفع دعوى» أو ملف المثال.</li>
  </ol><p class="note">هذا نموذج محلي ببيانات تجريبية. لا يصدر أحكامًا أو يغيّر سجلات المحاكم.</p>`,button('close','إغلاق','','btn primary'));
}
const actions={
  ...registerActions,...judgementActions,
  close:()=>modal.close(),help:guide,print:()=>window.print(),browse:drawer,
  profile:()=>show('حساب القاضي التجريبي',fields([['الاسم','القاضي '+Judge.judge],['الدائرة','المدنية الثالثة'],['الحفظ',temporary?'مؤقت':'في هذا المتصفح'],['البيئة','محاكاة محلية']]),button('help','دليل الاستخدام','info')),
  notifications:()=>show('طلبات بانتظار القرار',cases.filter(c=>actionable(c)).map(c=>item('folder',number(c.number),esc(c.title),
    button('waiting','مراجعة ('+pending(c)+')','list','btn',`data-id="${esc(c.id)}"`))).join('')||empty('تم البت في جميع الطلبات'),'',true),
  waiting:b=>{openCase(b.dataset.id);ui.filter='waiting';main();},
  open:b=>openCase(b.dataset.id,b.dataset.tab,b.dataset.i),
  nav:b=>{ui.area=b.dataset.key;render();},
  tab:b=>{ui.tab=b.dataset.key;main();$('.tabs [aria-current]').focus({preventScroll:true});},
  prev:()=>{ui.page--;resultList();},next:()=>{ui.page++;resultList();},
  clear:()=>{resetFilters();registry();if(modal.open&&!$('#drawer')) modal.close();},
  filters,apply:()=>{
    Object.assign(ui,{status:$('#caseFilter').value,pending:$('#pending').checked,sort:$('#sort').value,page:1});
    modal.close();registry();if(matchMedia('(max-width: 950px)').matches) drawer();
  },
  all:()=>{ui.filter='';main();},
  document:b=>{
    const doc=current().documents[b.dataset.i];
    show(esc(doc.name),`<p class="muted">مستند تجريبي · ${number(current().number)}</p><p class="wrap">${esc(doc.body)}</p>`);
  },
  request:b=>openRequest(Number(b.dataset.i)),import:importer,
  manageRequest:b=>{startEditor(b);focusRequest(Number(b.dataset.i));},
  source:()=>show('مصدر الطلبات الفرعية',`<p>${current().id.startsWith('demo/')?'تُحاكي هذه الدعوى طلبات أُدخلت عند رفع دعوى.':'هذه نسخة محلية من طلبات دعوى مسجّلة في نموذج رفع دعوى.'}</p>
  <p>تظل المبالغ المطلوبة كما قدّمها صاحب الطلب. تُعرض المبالغ المقبولة والقرارات هنا فقط.</p>`,button('import','استيراد من رفع دعوى','inbox','btn primary')),
  choose:()=>$('#upload').click(),
  lookup:async()=>{
    $('#error').textContent='';
    $('#found').textContent='جارٍ البحث…';
    try {const list=await storage.filings();if($('#found')) listImports(list);}
    catch(err) {if($('#found')) $('#found').textContent=err.message;}
  },
  add:b=>saveImport(imports[b.dataset.i])
};
document.addEventListener('click',async event=>{
  const b=event.target.closest('button[data-action]');
  if(!b||b.matches(':disabled')||saving) return;
  try {
    if(ui.area==='judgement' && ['nav','open','home','caseFile','requestsFile','notifications','waiting'].includes(b.dataset.action) && !canLeaveEditor()) return;
    await actions[b.dataset.action](b);
  }
  catch(err) {if(modal.open) error(err.message);else toast(err.message);}
});
modal.addEventListener('cancel',event=>{if(saving) event.preventDefault();});
document.addEventListener('input',event=>{
  if(event.target.id==='search') {ui.search=event.target.value;ui.page=1;resultList();}
});
document.addEventListener('change',async event=>{
  const el=event.target;
  if(el.id==='filter') {ui.filter=el.value;main();$('#filter').focus({preventScroll:true});}
  if(el.id==='upload' && el.files.length) {
    $('#error').textContent='';$('#found').textContent='';
    const file=el.files[0];el.value='';
    try {
      if(file.size>2*1024*1024) throw Error('حجم الملف أكبر من 2 ميغابايت. اختر سجلًا دون محتوى المرفقات.');
      const c=Judge.registered(JSON.parse(await file.text()));
      if($('#found')) listImports([c]);
    } catch(err) {if($('#error')) error(err.constructor===Error?err.message:'تعذر قراءة الملف. اختر سجل JSON مطابقًا للمثال.');}
  }
});
start();
