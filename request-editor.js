'use strict';
// An entry belongs to one request in the current editor. Only explicit approval writes a decision.
const requestEdits=new Map();
const blankRequest=()=>({mode:'',reason:'',value:'',editing:false});
const requestValues=r=>requestEdits.get(r.id)||blankRequest();
function savedRequests(c) {
  if(requestsLocked(c))return [];
  return (edit.requestDrafts||[]).filter(([id,v])=>{
    const r=c.requests.find(x=>x.id===id);
    return r && !!v.editing===!!findDecision(c,r) && (v.base??0)===Judge.revision(lastRecord(c,r));
  }).map(([id,v])=>[id,{mode:v.mode,value:v.value,reason:v.reason,editing:!!v.editing,base:v.base??0}]);
}
function loadRequestEdits(c) {
  requestEdits.clear();
  for(const [id,values] of savedRequests(c))requestEdits.set(id,values);
}
function requestSnapshots(c) {
  const result=[];
  for(const r of c.requests) {
    const {mode,value,reason,editing}=requestValues(r);
    if(mode||value||reason)result.push([r.id,{mode,value,reason,editing,base:Judge.revision(lastRecord(c,r))}]);
  }
  return result;
}
function requestsChanged(){
  const c=current();
  return JSON.stringify(requestSnapshots(c))!==JSON.stringify(savedRequests(c));
}
function requestInfo(c,r) {
  return `<details class="request-info"><summary>تفاصيل الطلب</summary>
    <p class="wrap">${esc(r.reason)}</p>
    <p>مقدّم الطلب · ${esc(c.applicant)} (${esc(c.role)})</p>
    <p>ضد · ${esc(r.target)} · ${dateTag(c.submitted)}</p>
    ${c.documents.length?`<details><summary>${icon('clip')} مرفقات الدعوى (${c.documents.length})</summary>
      ${c.documents.map(f=>`<div class="doc"><strong>${esc(f.name)}</strong><p class="wrap">${esc(f.body||'يتوفر اسم المرفق فقط.')}</p></div>`).join('')}</details>`:''}
  </details>`;
}
function requestTotals(c){
  return `<div class="row"><h2 id="requestsHeading">طلبات رفع الدعوى <span class="count">${c.requests.length}</span></h2>
      <span class="file-progress">${pending(c)?remainingLabel(c):'تم البت في جميع الطلبات'}</span></div>
    ${c.requests.some(r=>r.amount!==null)?`<div class="request-totals">
      <span>إجمالي المطلوب <strong>${bd(Judge.total(c.requests,'amount'))}</strong></span>
      <span>المقبول المعتمد <strong class="total-awarded">${bd(Judge.total(c.requests.map(r=>findDecision(c,r)||{}),'accepted'))}</strong></span>
    </div>`:''}
    <p class="decision-policy">${icon('info')}${requestsLocked(c)?'صدر الحكم النهائي. الطلبات للقراءة فقط.':'يمكن تعديل القرار أو إلغاؤه حتى صدور الحكم النهائي.'}</p>`;
}
function requestDesk(c){
  return `<section class="panel request-desk" id="requestDesk" tabindex="-1" aria-labelledby="requestsHeading">
      <div id="requestSummary" aria-live="polite">${requestTotals(c)}</div>
      ${c.requests.map((r,i)=>`<article tabindex="-1" class="inline-request" aria-labelledby="requestTitle${i}" id="request${i}" data-i="${i}">${requestContent(c,r,i)}</article>`).join('')}
    </section>`;
}
function decisionTrail(record) {
  if(!record?.history?.length)return '';
  return `<details class="decision-trail"><summary>سجل التعديلات (${record.history.length})</summary>
    ${[record,...record.history].map((d,i)=>`<div>
      <strong>${d.cancelled?'إلغاء القرار':Judge.modes[d.mode]}${d.accepted!=null?' · '+bd(d.accepted):''}</strong>
      ${i===0?'<span class="current-mark">الحالي</span>':''}
      ${d.reason?`<p class="wrap">${esc(d.reason)}</p>`:''}
      <small>${esc(d.judge)} · ${number(stamp(d.at))}</small></div>`).join('')}
    </details>`;
}
function requestContent(c,r,i) {
  const d=findDecision(c,r),locked=requestsLocked(c),v=locked?blankRequest():requestValues(r);
  const review=v.review,trail=decisionTrail(lastRecord(c,r));
  const heading=`<div class="request-top">
    <h3 id="requestTitle${i}"><span class="req-index">${String(i+1).padStart(2,'0')}</span>${esc(r.name)}</h3>
    ${d?badge(d):locked?'<span class="badge waiting">دون قرار</span>':''}</div>
    <div class="request-facts"><span>${r.amount===null?'غير مالي':'المطلوب <strong>'+bd(r.amount)+'</strong>'}</span>
    ${requestInfo(c,r)}</div>`;
  if(locked&&!d)return heading+trail+'<p class="request-error" role="alert"></p>';
  if((d&&!v.editing)||review){
    const result=review||d;
    const actions=locked?'':v.revoking?`<div class="undo-confirm" role="group" aria-label="تأكيد إلغاء القرار">
       <p>هل تريد إلغاء القرار وإعادة هذا الطلب إلى قيد المراجعة؟${d.accepted?' سيُخصم المبلغ المقبول من الإجمالي.':''}</p>
       <div class="decision-buttons">${button('confirmRevoke','تأكيد الإلغاء','close','btn danger')}${button('discardEdit','الاحتفاظ بالقرار')}</div></div>`:
      `<div class="decision-buttons manage-decision">${button('reviseRequest','تعديل القرار','edit','btn')}
       ${button('revokeRequest','إلغاء القرار','close','btn undo-decision')}</div>`;
    return heading+`<div class="decision-record ${review?'to-confirm':''}">
      <div class="row"><strong>${Judge.modes[result.mode]}</strong>
       ${result.accepted!=null?`<strong class="awarded">${bd(result.accepted)}</strong>`:''}</div>
      <p class="wrap">سبب قرار القاضي · ${esc(result.reason||'لم يُذكر سبب')}</p>
      ${!review?`<small>${esc(d.judge)} · ${number(stamp(d.at))}</small>${actions}`:
        `<p class="muted">${d?'سيحل هذا القرار محل القرار السابق لهذا الطلب فقط.':'سيُعتمد هذا الطلب وحده.'}</p>
        <div class="decision-buttons">${button('confirmRequest',d?'اعتماد التعديل':'اعتماد القرار','check',result.mode==='reject'?'btn danger':'btn primary')}
        ${button('editRequest',d?'العودة للتعديل':'تعديل القرار','edit')}
        ${button('discardEdit',d?'تجاهل التعديل':'مسح الاختيار','','link')}</div>`}
    </div>${trail}<p class="request-error" role="alert"></p>`;
  }
  const modes=r.amount===null?['yes','reject']:['full','change','reject'];
  const required=['reject','change'].includes(v.mode);
  return heading+`${d?`<div class="editing-decision">القرار الحالي · ${Judge.modes[d.mode]}${d.accepted?' · '+bd(d.accepted):''}</div>`:''}
    <fieldset class="modes request-modes" aria-label="قرار القاضي في الطلب ${i+1}، ${esc(r.name)}">
    ${modes.map(key=>`<label class="${key}" title="${Judge.modes[key]}">
    <input type="radio" name="decision${i}" value="${key}" data-request-field="mode" aria-describedby="requestError${i}" ${v.mode===key?'checked':''}>
    ${icon(key==='change'?'edit':key==='reject'?'denied':'approved')}${key==='change'?'قبول بمبلغ معدّل':key==='reject'?'رفض':'قبول'}</label>`).join('')}
    </fieldset>
    <div class="decision-inputs">
      ${r.amount===null?'':`<label class="request-amount" ${v.mode==='change'?'':'hidden'}>المبلغ المعدّل (د.ب)
       <input data-request-field="value" dir="ltr" type="text" inputmode="decimal" value="${esc(v.value)}" placeholder="0.000" aria-describedby="requestError${i}"></label>`}
      <label class="judge-reason">سبب قرار القاضي <span class="reason-needed">${required?'(مطلوب)':v.mode?'(اختياري)':''}</span>
        <textarea data-request-field="reason" rows="1" maxlength="1500" placeholder="اكتب السبب هنا…" aria-describedby="requestError${i}" ${required?'required':''}>${esc(v.reason)}</textarea></label>
      ${button('reviewRequest',d?'مراجعة التعديل':'مراجعة القرار','','btn review-request')}
    </div>
    ${button('discardEdit',d?'تجاهل التعديل':'مسح الاختيار','close','link clear-choice',d||v.mode||v.reason||v.value?'':'hidden')}
    <p class="request-error" id="requestError${i}" role="alert"></p>${trail}`;
}
function focusRequest(i){
  const row=$('#request'+i);
  row.scrollIntoView({block:'center'});
  row.focus({preventScroll:true});
}
function rowContext(el){
  const row=el.closest('.inline-request'),i=Number(row.dataset.i),c=current(),r=c.requests[i];
  return {c,row,i,r,v:requestValues(r)};
}
function redrawRequest({row,i},target){
  const c=current(),open=row.querySelector('.request-info')?.open;
  row.innerHTML=requestContent(c,c.requests[i],i);
  if(open)row.querySelector('.request-info').open=true;
  const el=target?row.querySelector(target):row;
  el.focus({preventScroll:true});
  if(el.getBoundingClientRect().bottom>window.innerHeight||el.getBoundingClientRect().top<0)el.scrollIntoView({block:'nearest'});
}
document.addEventListener('input',e=>{
  const el=e.target,key=el.dataset.requestField;
  if(!key||ui.area!=='judgement')return;
  const {row,r,v}=rowContext(el);
  v[key]=el.value;
  requestEdits.set(r.id,v);
  row.querySelector('.clear-choice').hidden=!(v.editing||v.mode||v.reason||v.value);
  row.querySelector('.request-error').textContent='';
  row.querySelectorAll('[aria-invalid]').forEach(x=>x.removeAttribute('aria-invalid'));
  if(key==='mode'){
    const amount=row.querySelector('.request-amount');
    if(amount)amount.hidden=v.mode!=='change';
    const required=['reject','change'].includes(v.mode);
    row.querySelector('.reason-needed').textContent=required?'(مطلوب)':'(اختياري)';
    row.querySelector('textarea').required=required;
  }
});
function reviewRequest(b) {
  const ctx=rowContext(b),{c,row,r,v}=ctx;
  try{
    const result=Judge.decision(c,r,v),old=findDecision(c,r);
    if(old && old.mode===result.mode && old.accepted===result.accepted && old.reason===result.reason){
      row.querySelector('.request-error').textContent='لم يتغيّر القرار أو المبلغ أو السبب.';
      return;
    }
    v.review=result;
    redrawRequest(ctx,'[data-action=editRequest]');
  }catch(err){
    const key=!v.mode?'mode':err.message.includes('سبب')?'reason':'value';
    const field=row.querySelector('[data-request-field="'+key+'"]');
    row.querySelector('.request-error').textContent=err.message;
    if(field){field.setAttribute('aria-invalid','true');field.focus();}
  }
}
async function saveRequest(b,revoke){
  const ctx=rowContext(b),{c,i,row,r,v}=ctx;
  const old=findDecision(c,r);
  if(saving || requestsLocked(c))return;
  if(revoke ? !v.revoking||!old : !v.review||!!old!==v.editing)return;
  const d=Judge.revise(c,r,lastRecord(c,r),revoke?null:v);
  saving=true;b.disabled=true;
  try{
    if(!temporary)await storage.decide(d,c.route);
    local.decisions=local.decisions.filter(x=>x.caseId!==c.id||x.requestId!==r.id);
    local.decisions.push(d);
    merge();
    requestEdits.delete(r.id);
    redrawRequest(ctx);
    $('#requestSummary').innerHTML=requestTotals(current());
    header();channel?.postMessage('decision');
    toast(revoke?'أُلغي القرار وعاد الطلب '+(i+1)+' إلى قيد المراجعة.':
      (old?'تم تعديل القرار على الطلب ':'تم اعتماد القرار التجريبي على الطلب ')+(i+1)+' فقط.');
  }catch(err){
    // Refresh the conflicting row only. Keep other drafts tied to the revisions the judge reviewed.
    try {
      const latest=await storage.load(),step=latest.steps.find(s=>s.id===c.id);
      const updated=latest.decisions.find(x=>x.caseId===c.id && x.requestId===r.id);
      if(Judge.finalRuling(c.route,step?.judgement)){
        local=latest;merge();startEditor({dataset:{id:c.id}});
        focusRequest(i);
      }else if(updated && Judge.revision(updated)!==Judge.revision(lastRecord(c,r))){
        local.decisions=local.decisions.filter(x=>x.caseId!==c.id||x.requestId!==r.id);
        local.decisions.push(updated);
        merge();requestEdits.delete(r.id);redrawRequest(ctx);
        $('#requestSummary').innerHTML=requestTotals(current());header();
      }
    }catch{}
    $('#request'+i+' .request-error').textContent=err.message;
  }finally{saving=false;b.disabled=false;}
}
const requestActions={
  jumpRequests:()=>{if(modal.open)modal.close();const panel=$('#requestDesk');panel.focus({preventScroll:true});panel.scrollIntoView({block:'start'});},
  reviewRequest,confirmRequest:b=>saveRequest(b,false),confirmRevoke:b=>saveRequest(b,true),
  reviseRequest:b=>{
    const ctx=rowContext(b),d=findDecision(ctx.c,ctx.r);
    if(!d||requestsLocked(ctx.c))return;
    requestEdits.set(ctx.r.id,{mode:d.mode,reason:d.reason||'',value:d.mode==='change'?Judge.money(d.accepted):'',editing:true});
    redrawRequest(ctx,'input:checked');
  },
  revokeRequest:b=>{
    const ctx=rowContext(b);
    if(!findDecision(ctx.c,ctx.r)||requestsLocked(ctx.c))return;
    requestEdits.set(ctx.r.id,{...blankRequest(),revoking:true});
    redrawRequest(ctx,'[data-action=discardEdit]');
  },
  discardEdit:b=>{
    const ctx=rowContext(b);
    requestEdits.delete(ctx.r.id);
    redrawRequest(ctx);
  },
  editRequest:b=>{
    const ctx=rowContext(b);
    delete ctx.v.review;
    redrawRequest(ctx,'input:checked');
  }
};
