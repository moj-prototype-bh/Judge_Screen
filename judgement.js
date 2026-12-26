'use strict';
const optionsByRoute={
  civil:{A:'قبول',P:'قبول جزئي',R:'رفض',N:'حكم غير نهائي'},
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
  // A saved choice from an earlier release was made by the judge.
  if(c.route==='civil' && edit.mode && !edit.modeSource)edit.modeSource='manual';
  loadRequestEdits(c);
  dirty=false;ui.area='judgement';render();window.scrollTo(0,0);
}
const editorNames=()=>Object.keys(optionsByRoute[current().route]);
const nonFinal=()=>current().route==='civil' && edit.mode==='N';
const canEdit=()=>['new','draft'].includes(edit.stage);
const canWrite=()=>canEdit()&&!judgementGate(current()).blocked;
const canChooseMode=()=>canEdit()||current().route==='civil'&&edit.stage==='ready';
const editorLabel=()=>optionsByRoute[current().route][edit.mode]||'';
function showJudgement(c) {
  const corr=c.route==='correction',cass=c.route==='cassation',locked=!canEdit(),disabled=locked?'disabled':'';
  const noun=cass?'القرار':'الحكم';
  const judges=[...new Set([c.assigned,...judgeLabels,'علي ناصر'].filter(Boolean))];
  const previous=c.meta.originals?.find(r=>r[0]===edit.original);
  const title=workflowNames[c.route];
  document.title=title+' | '+c.number;
  $('#main').innerHTML=`<div class="casebar judgement-tools">${gotoBook()}
    <div>${button('caseFile','ملف الدعوى','folder','link') }${button('inbox','الطلبات الواردة ('+(c.meta.inbox?.length||0)+')','inbox','btn') }${smallButton('print','طباعة','print')}</div></div>
    <section class="panel judge-header"><div>
    <div class="reference">${icon('gavel')}${title} · ${number(c.number)}</div>
    <h1>${esc(c.title)}</h1><div class="metadata"><span>${icon('court')}${esc(c.court||'لم تُحدّد المحكمة')}</span>
    <span>${icon('calendar')}${c.hearings[0]?dateTag(c.hearings[0].day):'لم تُحدّد جلسة'}</span>
    ${c.reference?`<span>المرجع ${number(c.reference)}</span>`:''}</div></div>
    <img class="courtroom-art" src="courtroom.svg" width="430" height="184" alt="">
    <span class="badge ${locked?'accepted':'waiting'}">${phases[edit.stage]}</span></section>
    <div class="judge-layout">
    ${requestDesk(c)}
    <div class="judge-writing"><section class="panel writing" id="rulingPanel" aria-labelledby="rulingHeading" tabindex="-1">
      <h2 id="rulingHeading"><span class="step-index">2</span>${title}</h2>
      <div id="rulingGuide" role="status"></div>
      ${cass?`<div class="note">${icon('info')}${esc(c.meta.exam)}${button('related','القضايا المرتبطة','','link')}</div>`:''}
      <fieldset class="ruling-fields" aria-label="الحكم الرئيسي" aria-describedby="rulingGuide">
      ${corr?`<div class="original"><div class="row"><strong>الحكم الأصلي</strong>${!locked?button('original','اختيار الحكم','list'):''}</div>
        <p>${previous?number(previous[0])+' · '+dateTag(previous[1])+' · '+esc(previous[2]):'حدّد حكمًا واحدًا من أحكام القضية قبل حفظ التصحيح.'}</p>
        ${previous?`<p class="wrap">${esc(previous[3])}</p>`:''}</div>`:''}
      <fieldset class="modes ${c.route==='civil'?'civil-modes':''}" ${canChooseMode()?'':'disabled'}><legend>نوع القرار في القضية${corr&&edit.mode==='C'?' · 1285':''}</legend>
      ${editorNames().map(key=>`<label><input type="radio" name="ruling" value="${key}" ${edit.mode===key?'checked':''}>${optionsByRoute[c.route][key]}</label>`).join('')}</fieldset>
      ${c.route==='civil'?'<div id="modeHint" role="status" hidden></div>':''}
      <div class="criteria editorline template-line">
        <label>قالب مسودة ${noun}<select data-field="template" ${disabled}>${choices([['','اختر القالب'],['base',corr&&edit.mode==='C'?'تصحيح الخطأ المادي · 641':'قالب '+noun+' التجريبي'],['brief','قالب مختصر · تجريبي']],edit.template)}</select></label>
      </div>
      ${nonFinal()?`<div class="criteria editorline"><label>تاريخ الجلسة الجديدة<input type="date" data-field="next" value="${esc(edit.next)}" ${canChooseMode()?'':'disabled'}></label>
      <label>وقت الجلسة<input type="time" data-field="time" value="${esc(edit.time)}" ${canChooseMode()?'':'disabled'}></label></div>`:''}
      ${rulingEditor(noun)}
      <div id="editorError" role="alert"></div>
      <p id="actionReason" hidden></p>
      <div class="writer-actions">${locked?'':button('draftSave','حفظ المسودة','file','btn primary')}
      ${edit.stage==='ready'?button('draftSave','حفظ التعديل','file','btn primary','hidden'):''}
      ${!cass && edit.stage==='draft'?button('ready','الحكم جاهز للمداولة','approved'):''}
      ${(edit.stage==='ready'||cass && edit.stage==='draft')?button('pronounce','محاكاة النطق ب'+noun,'gavel','btn primary'):''}
      ${edit.stage==='issued'?`<span class="positive">نطق تجريبي · ${number(stamp(edit.issuedAt))} · لم تُرسل إعلانات</span>`:''}</div>
      </fieldset>
      <p class="muted small-note">تجربة محلية دون إصدار حكم فعلي أو إعلان الأطراف.</p>
    </section>
    <aside class="judge-side"><section class="panel"><div class="row"><h2>هيئة المداولة</h2>${icon('users')}</div>
      <fieldset class="ruling-fields" aria-label="أعضاء المداولة" aria-describedby="rulingGuide">
      <label class="input">القاضي المكلّف<select data-field="judge" ${(!cass && c.assigned)||locked?'disabled':''}>${choices([['','غير مسندة'],...judges.map(j=>[j,j])],edit.judge)}</select></label>
      ${judges.map(j=>`<label class="member"><input type="checkbox" name="member" value="${esc(j)}" ${edit.members.includes(j)?'checked':''} ${locked||j===edit.judge?'disabled':''}>
        <span>${esc(j)}<small>${j===edit.judge?'القاضي المكلّف':'عضو مداولة'}</small></span><small>${j===edit.judge&&edit.savedAt?dateTag(edit.savedAt):''}</small></label>`).join('')}
      </fieldset>
      <small class="muted">تشكيل تجريبي · لم تُسجّل أصوات عن الأعضاء</small></section></aside></div>
    </div>`;
  refreshFlow(c);
}
function editorError(text) {
  $('#editorError').textContent=text;
  $('#editorError').scrollIntoView({block:'nearest'});
  return false;
}
function validateEditor() {
  const c=current(),gate=judgementGate(c);
  if(gate.blocked){
    if(modal.open)error(gate.text);
    else nextPending();
    return false;
  }
  if(rulingNeedsReview())return editorError('راجع المنطوق واختر النص الذي تريد حفظه.');
  if(!edit.judge||!edit.members.includes(edit.judge)){
    editorError('اختر القاضي المكلّف ضمن هيئة المداولة.');
    $('[data-field=judge]').focus();
    return false;
  }
  if(c.route==='correction'&&!c.meta.originals.some(r=>r[0]===edit.original))return editorError('اختر الحكم الأصلي أولًا.');
  if(!editorNames().includes(edit.mode)||edit.type!==edit.mode)return editorError('اختر نوع القرار في القضية.');
  if(c.route==='cassation' && edit.mode==='R'&&!c.meta.exam&&!c.meta.scan)return editorError('يلزم رأي الفحص أو مستند الفحص.');
  if(!edit.template||!edit.text.trim())return editorError('اختر قالب المسودة وأدخل نص المنطوق.');
  if(nonFinal()&&(!edit.time||!edit.next||edit.next<c.filed))return editorError('أدخل تاريخ الجلسة الجديدة بعد القيد مع وقتها.');
  return true;
}
function syncDraftActions(){
  const next=$('.writer-actions [data-action=ready], .writer-actions [data-action=pronounce]');
  const save=$('.writer-actions [data-action=draftSave]');
  if(!save)return;
  const review=rulingNeedsReview(),blocked=judgementGate(current()).blocked;
  if(edit.stage==='ready')save.hidden=!(dirty||review);
  save.disabled=review;
  if(next)next.disabled=dirty||review;
  if(blocked)return;
  const message=review?'اختر الصياغة بعد المراجعة للمتابعة.':
    dirty&&next?(edit.stage==='ready'?'احفظ التعديل ثم أعد تأكيد الجاهزية للمداولة.':'احفظ تغييرات المسودة قبل المتابعة.'):'';
  $('#actionReason').textContent=message;
  $('#actionReason').hidden=!message;
  for(const button of [save,next].filter(Boolean)){
    if(button.disabled)button.setAttribute('aria-describedby','actionReason');
    else button.removeAttribute('aria-describedby');
  }
}
function chooseMode(mode,source){
  const c=current();
  if(!canChooseMode()||judgementGate(c).blocked||!editorNames().includes(mode))return;
  if(c.route==='civil')edit.modeSource=source;
  Object.assign(edit,{mode,type:mode,template:mode==='C'?'base':edit.template||'base',next:'',time:''});
  dirty=true;main();
  $('input[name=ruling]:checked').focus({preventScroll:true});
}
function updateEditor(e) {
  const el=e.target,key=el.dataset.field;
  if(ui.area!=='judgement'||modal.open||!el.closest('.ruling-fields')||el.matches(':disabled'))return;
  if(key==='text' && edit.stage!=='issued'){
    edit.text=el.value;dirty=true;
    $('#editorError').textContent='';
    updateRulingNote();syncDraftActions();
    return;
  }
  if(el.name==='ruling')return chooseMode(el.value,'manual');
  if(!canWrite()&&!(canChooseMode() && nonFinal() && ['next','time'].includes(key)))return;
  $('#editorError').textContent='';
  if(el.name==='member') {
    edit.members=[...document.querySelectorAll('.member input:checked')].map(x=>x.value);dirty=true;
  } else if(key) {
    edit[key]=el.value;dirty=true;
    if(['template','next','time'].includes(key)){
      const c=current(),gate=judgementGate(c);
      syncRuling(c,gate);
      $('#rulingGuide').innerHTML=rulingGuidance(c,gate);
    }
    if(key==='judge'){edit.members=[...new Set([...edit.members,el.value].filter(Boolean))];main();}
  }
  syncDraftActions();
}
document.addEventListener('input',updateEditor);
function nextPhase(stage) {
  if(judgementGate(current()).blocked)return nextPending();
  if(dirty) return editorError('احفظ تغييرات المسودة قبل المتابعة.');
  if(!validateEditor())return;
  const issue=stage==='issued';
  const c=current(),final=issue&&!nonFinal();
  const policy=final?'بعد النطق النهائي لن تتمكن من تعديل قرارات الطلبات أو إلغائها.':
    issue?'هذا حكم غير نهائي. تبقى قرارات الطلبات قابلة للتعديل والإلغاء.':
    'يمكنك تعديل المنطوق وقرارات الطلبات قبل النطق النهائي. إذا تغيّر المنطوق، احفظه وأعد تأكيد الجاهزية.';
  show(issue?'تأكيد محاكاة النطق':'تأكيد الجاهزية للمداولة',
    `<p>${number(current().number)} · ${esc(editorLabel())}</p><p class="wrap">${esc(edit.text)}</p>
    <p class="note">${policy}</p>
    <p>الطلبات المعتمدة · ${c.requests.length} من ${c.requests.length}</p>
    <p>المقبول المعتمد · ${bd(Judge.total(c.requests.map(r=>findDecision(c,r)||{}),'accepted'))}</p>`,
    button('advance',issue?'تأكيد المحاكاة':'تأكيد الجاهزية','check','btn primary',`data-stage="${stage}"`)+cancel());
}
async function persistJudgement(stage) {
  const c=current(),saved=c.step.judgement;
  if(!validateEditor())return;
  const phase=saved?.stage||'new';
  const allowed=stage==='draft'?(['draft','new'].includes(phase)||phase==='ready'&&dirty):stage==='ready'?phase==='draft' && c.route!=='cassation':
    stage==='issued'&&phase===(c.route==='cassation'?'draft':'ready');
  if(!allowed || stage!=='draft' && dirty) throw Error('تغيّرت مرحلة الحكم. راجع المسودة المحفوظة.');
  const at=new Date().toISOString();
  const final=stage==='issued'&&!nonFinal();
  const judgement={...structuredClone(edit),requestDrafts:final?[]:requestSnapshots(c),stage,[{draft:'savedAt',ready:'readyAt',issued:'issuedAt'}[stage]]:at};
  if(stage==='draft')delete judgement.readyAt;
  const changes={judgement};
  if(stage==='issued'&&nonFinal())Object.assign(changes,{ongoing:'N',previous:c.hearings[0]?.day,reason:'حكم غير نهائي',hearing:{day:edit.next,time:edit.time,kind:'جلسة '+c.session,place:c.room}});
  await saveStep(c,changes,phases[stage]);
  edit=structuredClone(current().step.judgement);if(final)requestEdits.clear();
  dirty=false;main();
  jumpJudgement();
}
const judgementActions={
  ...requestActions,
  restoreMode:()=>chooseMode(suggestedMode(current()),'auto'),
  work:startEditor,
  original:()=>canWrite()&&show('اختيار الحكم الأصلي',current().meta.originals.map(([id,date,name,text])=>`<label class="member">
    <input name="original" type="radio" value="${id}" ${id===edit.original?'checked':''}><span>${name} · ${number(id)} · ${dateTag(date)}<small>${text}</small></span></label>`).join(''),
    button('selectOriginal','اختيار الحكم','check','btn primary')+cancel()),
  selectOriginal:()=>{
    if(!canWrite())return;
    const original=$('[name="original"]:checked')?.value;
    if(!original)return error('اختر حكمًا واحدًا.');
    edit.original=original;dirty=true;modal.close();main();
  },
  generate:()=>acceptWording(true),
  useProposal:()=>acceptWording(true),
  keepWording:()=>acceptWording(false),
  draftSave:()=>persistJudgement('draft'),ready:()=>nextPhase('ready'),pronounce:()=>nextPhase('issued'),
  advance:b=>persistJudgement(b.dataset.stage)
};
