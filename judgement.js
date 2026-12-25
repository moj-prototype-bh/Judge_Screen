'use strict';
const optionsByRoute={
  civil:{A:'قبول',R:'رفض',N:'حكم غير نهائي'},
  correction:{C:'تصحيح الخطأ المادي',R:'رفض'},
  cassation:{R:'عدم قبول الطعن',A:'قبول الطلب المستعجل',N:'رفض الطلب المستعجل'}
};
const phases={new:'قيد الإعداد',draft:'مسودة محفوظة',ready:'جاهز للمداولة',issued:'تم النطق التجريبي'};
let edit,dirty=false;
function canLeaveEditor(){
  return (!dirty && !requestsChanged()) || window.confirm('توجد تعديلات غير محفوظة في المسودة أو قرارات الطلبات. هل تريد مغادرة الشاشة وتجاهلها؟');
}
function startEditor(b){
  if(modal.open)modal.close();
  ui.selected=b.dataset.id||ui.selected;
  const c=current();
  edit=structuredClone(c.step.judgement||{stage:'new',mode:'',text:'',original:'',judge:c.assigned,template:'',next:'',time:'',members:[c.assigned].filter(Boolean)});
  loadRequestEdits(c);
  dirty=false;ui.area='judgement';render();window.scrollTo(0,0);
}
const editorNames=()=>Object.keys(optionsByRoute[current().route]);
const nonFinal=()=>current().route==='civil' && edit.mode==='N';
const canEdit=()=>['new','draft'].includes(edit.stage);
const editorLabel=()=>optionsByRoute[current().route][edit.mode]||'';
function showJudgement(c) {
  const corr=c.route==='correction',cass=c.route==='cassation',locked=!canEdit(),disabled=locked?'disabled':'';
  const noun=cass?'القرار':'الحكم';
  const judges=[...new Set([c.assigned,...judgeLabels,'علي ناصر'].filter(Boolean))];
  const previous=c.meta.originals?.find(r=>r[0]===edit.original);
  const title=workflowNames[c.route];
  document.title=title+' | '+c.number;
  $('#main').innerHTML=`<div class="casebar">${gotoBook()}
    <div>${button('caseFile','ملف الدعوى','folder','link') }${button('jumpRequests','طلبات رفع الدعوى ('+c.requests.length+')','list','btn jump-requests') }${button('inbox','الطلبات الواردة ('+(c.meta.inbox?.length||0)+')','inbox','btn') }${smallButton('print','طباعة','print')}</div></div>
    <section class="panel judge-header"><div>
    <div class="reference">${icon('gavel')}${title} · ${number(c.number)}</div>
    <h1>${esc(c.title)}</h1><div class="metadata"><span>${icon('court')}${esc(c.court||'لم تُحدّد المحكمة')}</span>
    <span>${icon('calendar')}${c.hearings[0]?dateTag(c.hearings[0].day):'لم تُحدّد جلسة'}</span>
    ${c.reference?`<span>المرجع ${number(c.reference)}</span>`:''}</div></div>
    <span class="badge ${locked?'accepted':'waiting'}">${phases[edit.stage]}</span></section>
    <div class="judge-layout">
    <div class="judge-writing"><section class="panel writing">
      <h2>${title}</h2>
      ${cass?`<div class="note">${icon('info')}${esc(c.meta.exam)}${button('related','القضايا المرتبطة','','link')}</div>`:''}
      ${corr?`<div class="original"><div class="row"><strong>الحكم الأصلي</strong>${!locked?button('original','اختيار الحكم','list'):''}</div>
        <p>${previous?number(previous[0])+' · '+dateTag(previous[1])+' · '+esc(previous[2]):'حدّد حكمًا واحدًا من أحكام القضية قبل حفظ التصحيح.'}</p>
        ${previous?`<p class="wrap">${esc(previous[3])}</p>`:''}</div>`:''}
      <fieldset class="modes" ${disabled}><legend>قرار القاضي في القضية</legend>
      ${editorNames().map(key=>`<label><input type="radio" name="ruling" value="${key}" ${edit.mode===key?'checked':''}>${optionsByRoute[c.route][key]}</label>`).join('')}</fieldset>
      <div class="criteria editorline">
        <label>نوع القرار<select id="rulingType" data-field="type" ${disabled}>
          ${choices([['','اختر نوع القرار'],...(edit.mode?[[edit.mode,editorLabel()+(corr && edit.mode==='C'?' · 1285':'')]]:[])],edit.type)}</select></label>
        <label>قالب مسودة ${noun}<select data-field="template" ${disabled}>${choices([['','اختر القالب'],['base',corr&&edit.mode==='C'?'تصحيح الخطأ المادي · 641':'قالب '+noun+' التجريبي'],['brief','قالب مختصر · تجريبي']],edit.template)}</select></label>
      </div>
      ${nonFinal()?`<div class="criteria editorline"><label>تاريخ الجلسة الجديدة<input type="date" data-field="next" value="${esc(edit.next)}" ${disabled}></label>
      <label>وقت الجلسة<input type="time" data-field="time" value="${esc(edit.time)}" ${disabled}></label></div>`:''}
      <div class="row draft-header"><h3>منطوق ${noun}</h3>${locked?'':button('generate',edit.text?'إعادة إنشاء النص':'إنشاء مسودة '+noun,'edit','link')}</div>
      <textarea id="rulingText" data-field="text" aria-label="منطوق ${noun}" placeholder="أدخل نص المنطوق أو استخدم القالب المحدد…" maxlength="12000" rows="6" ${locked?'readonly':''}>${esc(edit.text)}</textarea>
      <div id="editorError" role="alert"></div>
      <div class="writer-actions">${locked?'':button('draftSave','حفظ المسودة','file','btn primary')}
      ${!cass && edit.stage==='draft'?button('ready','الحكم جاهز للمداولة','approved'):''}
      ${(edit.stage==='ready'||cass && edit.stage==='draft')?button('pronounce','محاكاة النطق ب'+noun,'gavel','btn primary'):''}
      ${edit.stage==='issued'?`<span class="positive">نطق تجريبي · ${number(stamp(edit.issuedAt))} · لم تُرسل إعلانات</span>`:''}</div>
      <p class="muted small-note">تجربة محلية دون إصدار حكم فعلي أو إعلان الأطراف.</p>
    </section>
    <aside class="judge-side"><section class="panel"><div class="row"><h2>هيئة المداولة</h2>${icon('users')}</div>
      <label class="input">القاضي المكلّف<select data-field="judge" ${!cass||locked?'disabled':''}>${choices([['','غير مسندة'],...judges.map(j=>[j,j])],edit.judge)}</select></label>
      ${judges.map(j=>`<label class="member"><input type="checkbox" name="member" value="${esc(j)}" ${edit.members.includes(j)?'checked':''} ${locked||j===edit.judge?'disabled':''}>
        <span>${esc(j)}<small>${j===edit.judge?'القاضي المكلّف':'عضو مداولة'}</small></span><small>${j===edit.judge&&edit.savedAt?dateTag(edit.savedAt):''}</small></label>`).join('')}
      <small class="muted">تشكيل تجريبي · لم تُسجّل أصوات عن الأعضاء</small></section></aside></div>
    ${requestDesk(c)}
    </div>`;
}
function editorError(text) {
  $('#editorError').textContent=text;
  $('#editorError').scrollIntoView({block:'nearest'});
  return false;
}
function validateEditor() {
  const c=current();
  if(!edit.judge||!edit.members.includes(edit.judge))return editorError('يلزم إسناد الدعوى إلى قاضٍ ضمن هيئة المداولة.');
  if(c.route==='correction'&&!c.meta.originals.some(r=>r[0]===edit.original))return editorError('اختر الحكم الأصلي أولًا.');
  if(!editorNames().includes(edit.mode)||edit.type!==edit.mode)return editorError('اختر قرار القاضي ونوع القرار.');
  if(c.route==='cassation' && edit.mode==='R'&&!c.meta.exam&&!c.meta.scan)return editorError('يلزم رأي الفحص أو مستند الفحص.');
  if(!edit.template||!edit.text.trim())return editorError('اختر قالب المسودة وأدخل نص المنطوق.');
  if(nonFinal()&&(!edit.time||!edit.next||edit.next<c.filed))return editorError('أدخل تاريخ الجلسة الجديدة بعد القيد مع وقتها.');
  return true;
}
function updateEditor(e) {
  if(ui.area!=='judgement'||modal.open||!canEdit())return;
  const el=e.target,key=el.dataset.field;
  if(el.name==='ruling') {
    if(edit.text && edit.mode!==el.value&&!window.confirm('سيؤدي تغيير القرار إلى مسح نص المسودة في المحرر. هل تريد المتابعة؟'))return main();
    const correction=el.value==='C';
    Object.assign(edit,{mode:el.value,type:el.value,template:correction?'base':'',text:'',next:'',time:''});
    dirty=true;main();
  } else if(el.name==='member') {
    edit.members=[...document.querySelectorAll('.member input:checked')].map(x=>x.value);dirty=true;
  } else if(key) {
    edit[key]=el.value;dirty=true;
    if(key==='judge'){edit.members=[...new Set([...edit.members,el.value].filter(Boolean))];main();}
  }
}
document.addEventListener('input',updateEditor);
function nextPhase(stage) {
  if(dirty) return editorError('احفظ تغييرات المسودة قبل المتابعة.');
  if(!validateEditor())return;
  const issue=stage==='issued';
  const c=current(),final=issue&&!nonFinal();
  const policy=final?'سيُقفل الحكم النهائي وقرارات الطلبات. سيُحتسب المعتمد فقط.':
    issue?'هذا حكم غير نهائي. تبقى قرارات الطلبات قابلة للتعديل والإلغاء.':
    'ستُقفل مسودة الحكم للمداولة. يمكنك تعديل قرارات الطلبات أو إلغاؤها حتى النطق النهائي.';
  show(issue?'تأكيد محاكاة النطق':'تأكيد الجاهزية للمداولة',
    `<p>${number(current().number)} · ${esc(editorLabel())}</p><p class="wrap">${esc(edit.text)}</p>
    <p class="note">${policy}</p>
    ${final?`<p>الطلبات دون قرار · ${pending(c)} من ${c.requests.length}</p>
    <p>المقبول المعتمد · ${bd(Judge.total(c.requests.map(r=>findDecision(c,r)||{}),'accepted'))}</p>
    ${requestSnapshots(c).length||[...requestEdits.values()].some(v=>v.revoking)?'<p class="wrap">توجد تغييرات غير مؤكدة على الطلبات. ستُستبعد عند النطق النهائي.</p>':''}`:''}`,
    button('advance',issue?'تأكيد المحاكاة':'تأكيد الجاهزية','check','btn primary',`data-stage="${stage}"`)+cancel());
}
async function persistJudgement(stage) {
  const c=current(),saved=c.step.judgement;
  if(!validateEditor())return;
  const phase=saved?.stage||'new';
  const allowed=stage==='draft'?['draft','new'].includes(phase):stage==='ready'?phase==='draft' && c.route!=='cassation':
    stage==='issued'&&phase===(c.route==='cassation'?'draft':'ready');
  if(!allowed || stage!=='draft' && dirty) throw Error('تغيّرت مرحلة الحكم. راجع المسودة المحفوظة.');
  const at=new Date().toISOString();
  const final=stage==='issued'&&!nonFinal();
  const judgement={...structuredClone(edit),requestDrafts:final?[]:requestSnapshots(c),stage,[{draft:'savedAt',ready:'readyAt',issued:'issuedAt'}[stage]]:at};
  const changes={judgement};
  if(stage==='issued'&&nonFinal())Object.assign(changes,{ongoing:'N',previous:c.hearings[0]?.day,reason:'حكم غير نهائي',hearing:{day:edit.next,time:edit.time,kind:'جلسة '+c.session,place:c.room}});
  await saveStep(c,changes,phases[stage]);
  edit=structuredClone(current().step.judgement);if(final)requestEdits.clear();
  dirty=false;main();
}
const judgementActions={
  ...requestActions,
  work:startEditor,
  original:()=>show('اختيار الحكم الأصلي',current().meta.originals.map(([id,date,name,text])=>`<label class="member">
    <input name="original" type="radio" value="${id}" ${id===edit.original?'checked':''}><span>${name} · ${number(id)} · ${dateTag(date)}<small>${text}</small></span></label>`).join(''),
    button('selectOriginal','اختيار الحكم','check','btn primary')+cancel()),
  selectOriginal:()=>{
    const original=$('[name="original"]:checked')?.value;
    if(!original)return error('اختر حكمًا واحدًا.');
    edit.original=original;dirty=true;modal.close();main();
  },
  generate:()=>{
    if(!canEdit())return;
    if(!edit.template||!edit.type)return editorError('اختر القرار والقالب أولًا.');
    if(current().route==='correction'&&!edit.original)return editorError('اختر الحكم الأصلي أولًا.');
    if(edit.text&&!window.confirm('إعادة إنشاء النص ستستبدل النص الموجود في المحرّر. هل تريد المتابعة؟'))return;
    const c=current();
    edit.text=(edit.template==='base'?'مسودة تجريبية في القضية رقم '+c.number+'\n'+c.title+'\n\n':'')+editorLabel()+(edit.original?' · الحكم الأصلي '+edit.original:'')+(nonFinal()&&edit.next?'\nالجلسة الجديدة '+dateText(edit.next):'');
    dirty=true;main();$('#rulingText').focus();
  },
  draftSave:()=>persistJudgement('draft'),ready:()=>nextPhase('ready'),pronounce:()=>nextPhase('issued'),
  advance:b=>persistJudgement(b.dataset.stage)
};
