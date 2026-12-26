'use strict';
// Only approved decisions count. An open revision must be finished or discarded before using the ruling.
function judgementGate(c) {
  const total=c.requests.length, left=pending(c);
  const editing=c.requests.findIndex(r=>requestValues(r).editing||requestValues(r).revoking);
  const next=editing>=0?editing:c.requests.findIndex(r=>!findDecision(c,r));
  const closed=requestsLocked(c);
  const blocked=!closed && next>=0;
  const label=String(next+1).padStart(2,'0');
  const text=editing>=0
    ?`أكمل التعديل على الطلب ${label} أو تراجع عنه لتفعيل إجراءات الحكم.`
    :left?`اعتمد قرارًا لكل طلب فرعي لتفعيل إجراءات الحكم. المتبقي ${left} من ${total}.`:'';
  return {total,left,done:total-left,next,label,editing,blocked,closed,text};
}
function requestProgress(c,g) {
  const complete=!g.left && !g.closed;
  const cue=g.closed?'صدر الحكم النهائي. الطلبات للقراءة فقط.':
    g.editing>=0?g.text:complete?'يمكنك تعديل القرارات أو إلغاؤها حتى صدور الحكم النهائي.':
    'اختر قرارًا لكل طلب، ثم راجعه واعتمده لتفعيل الحكم الرئيسي.';
  const jump=g.closed?'':g.blocked?
    button('nextPending','الطلب '+g.label,'down','link progress-jump'):
    button('jumpJudgement',edit.stage==='issued'?'عرض الحكم':'الانتقال إلى الحكم','left','link progress-jump');
  return `<div class="row"><h2 id="requestsHeading"><span class="step-index">1</span>الطلبات الفرعية</h2>
    <span class="file-progress ${complete?'complete':''}">${complete?icon('approved'):''}تم اعتماد ${g.done} من ${g.total}</span></div>
    ${g.total?`<progress aria-label="قرارات الطلبات المعتمدة" max="${g.total}" value="${g.done}"></progress>`:''}
    <div class="step-cue"><p class="decision-policy">${cue}</p>${jump}</div>`;
}
function rulingGuidance(c,g) {
  if(g.closed)return `<div class="step-message">${icon('lock')}صدر الحكم النهائي. الحكم والطلبات للقراءة فقط.</div>`;
  if(edit.stage==='issued')return `<div class="step-message">${icon('info')}صدر حكم غير نهائي. يمكنك تعديل قرارات الطلبات.</div>`;
  if(g.blocked)return `<div class="step-message blocked">${icon('lock')}<div>
    <strong>إجراءات الحكم غير متاحة بعد</strong><p id="gateReason">${g.text}</p>
    ${button('nextPending','العودة إلى الطلب '+g.label,'right','link')}</div></div>`;
  const ready=edit.stage==='ready';
  const hint=rulingNeedsReview()?'راجع صياغتك مع المنطوق المقترح أدناه قبل المتابعة.':
    ready?'احفظ أي تعديل قبل النطق، ثم أعد تأكيد الجاهزية.':
    c.route==='correction'?'حدّد الحكم الأصلي ثم اختر القرار.':
    !edit.judge?'اختر القاضي المكلّف في هيئة المداولة قبل حفظ المسودة.':
    edit.stage==='draft'?'راجع المسودة واحفظ أي تعديل قبل المتابعة.':
    c.route==='civil'?'راجع نوع القرار والمنطوق، ثم احفظ المسودة.':'اختر نوع القرار، ثم راجع المنطوق واحفظ المسودة.';
  return `<div class="step-message available">${icon('approved')}<div><strong>تم اعتماد جميع الطلبات</strong><p>${hint}</p></div></div>`;
}
const suggestedMode=c=>Judge.civilOutcome(c,c.requests.map(r=>findDecision(c,r)));
function syncCivilMode(c,gate){
  if(c.route!=='civil'||edit.stage==='issued')return;
  const hint=$('#modeHint');
  const automatic=edit.modeSource!=='manual';
  const mode=gate.blocked?'':suggestedMode(c);
  hint.hidden=!mode;
  if(automatic){
    if(mode){
      if(edit.stage!=='new'&&edit.mode!==mode)dirty=true;
      edit.mode=edit.type=mode;
      edit.modeSource='auto';
    }
    for(const radio of document.querySelectorAll('.civil-modes input'))radio.checked=radio.value===mode;
  }
  if(!mode){hint.replaceChildren();return;}
  const recommended=optionsByRoute.civil[mode];
  const reason=mode==='R'?'رُفضت جميع الطلبات':mode==='A'?'قُبلت جميع الطلبات دون تعديل':
    c.requests.some(r=>findDecision(c,r)?.mode==='change')?'عُدّل مبلغ أحد الطلبات':'قُبلت بعض الطلبات ورُفض الباقي';
  hint.className=automatic?'automatic':'manual';
  hint.innerHTML=automatic?
    `<span>${icon('approved')}اختيار تلقائي · ${reason}. يمكنك تغييره.</span>`:
    `<span>${icon('edit')}اختيار يدوي${mode!==edit.mode?' · راجع توافق المنطوق مع اختيارك.':''}</span>
    ${button('restoreMode','العودة إلى الاختيار التلقائي «'+recommended+'»','history','link')}`;
}
function refreshFlow(c,justSaved) {
  const g=judgementGate(c);
  syncCivilMode(c,g);
  syncRuling(c,g);
  $('#requestSummary').innerHTML=requestProgress(c,g)+requestTotals(c);
  $('#rulingGuide').innerHTML=rulingGuidance(c,g);
  const panel=$('#rulingPanel');
  panel.classList.toggle('is-blocked',g.blocked);
  for(const fieldset of document.querySelectorAll('.ruling-fields')){
    fieldset.disabled=g.blocked;
  }
  const actionReason=$('#actionReason');
  actionReason.hidden=!g.blocked||edit.stage==='issued';
  actionReason.textContent=g.editing>=0?'أكمل تعديل الطلب '+g.label+' أو تراجع عنه أولًا.':
    `بقي ${g.left} من ${g.total} دون قرار معتمد.`;
  for(const el of document.querySelectorAll('.writer-actions button, [data-action=generate], [data-action=original]')){
    if(g.blocked)el.setAttribute('aria-describedby','gateReason');
    else el.removeAttribute('aria-describedby');
  }
  syncDraftActions();
  document.querySelector('.next-action')?.remove();
  if(justSaved!=null && g.next!==justSaved && !g.closed && edit.stage!=='issued'){
    const row=$('#request'+justSaved);
    const action=g.blocked?button('nextPending','متابعة إلى الطلب '+g.label,'left','btn next-action'):
      button('jumpJudgement','الانتقال إلى الحكم','left','btn primary next-action');
    row.insertAdjacentHTML('beforeend',action);
    const next=row.querySelector('.next-action');
    next.focus({preventScroll:true});
    next.scrollIntoView({block:'nearest'});
  }
}
function jumpJudgement(){
  const g=judgementGate(current());
  if(g.blocked)return focusRequest(g.next);
  const panel=$('#rulingPanel');
  panel.focus({preventScroll:true});
  panel.scrollIntoView({block:'start'});
}
function nextPending(){
  const {next}=judgementGate(current());
  if(next>=0)focusRequest(next);
}
