'use strict';
// An entry belongs to one request in the current editor. Only explicit approval writes a decision.
const requestEdits=new Map();
const blankRequest=()=>({mode:'',reason:'',value:''});
const requestValues=r=>requestEdits.get(r.id)||blankRequest();
function loadRequestEdits(c) {
  requestEdits.clear();
  for(const [id,values] of edit.requestDrafts||[]) {
    const r=c.requests.find(x=>x.id===id);
    if(r&&!findDecision(c,r)) requestEdits.set(id,{...values});
  }
}
function requestSnapshots(c) {
  const result=[];
  for(const r of c.requests) {
    if(findDecision(c,r))continue;
    const {mode,value,reason}=requestValues(r);
    if(mode||value||reason)result.push([r.id,{mode,value,reason}]);
  }
  return result;
}
function requestsChanged(){
  const c=current();
  const original=(edit.requestDrafts||[]).filter(([id])=>c.requests.some(r=>r.id===id&&!findDecision(c,r)));
  return JSON.stringify(requestSnapshots(c))!==JSON.stringify(original);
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
      <span class="file-progress">${pending(c)?pending(c)+' قيد المراجعة':'تم البت في جميع الطلبات'}</span></div>
    ${c.requests.some(r=>r.amount!==null)?`<div class="request-totals">
      <span>إجمالي المطلوب <strong>${bd(Judge.total(c.requests,'amount'))}</strong></span>
      <span>المقبول المعتمد <strong class="total-awarded">${bd(Judge.total(c.requests.map(r=>findDecision(c,r)||{}),'accepted'))}</strong></span>
    </div>`:''}`;
}
function requestDesk(c){
  return `<section class="panel request-desk" id="requestDesk" tabindex="-1" aria-labelledby="requestsHeading">
      <div id="requestSummary" aria-live="polite">${requestTotals(c)}</div>
      ${c.requests.map((r,i)=>`<article tabindex="-1" class="inline-request" aria-labelledby="requestTitle${i}" id="request${i}" data-i="${i}">${requestContent(c,r,i)}</article>`).join('')}
    </section>`;
}
function requestContent(c,r,i) {
  const d=findDecision(c,r),v=requestValues(r);
  const review=v.review && !d;
  const heading=`<div class="request-top">
    <h3 id="requestTitle${i}"><span class="req-index">${String(i+1).padStart(2,'0')}</span>${esc(r.name)}</h3>
    ${d?badge(d):''}</div>
    <div class="request-facts"><span>${r.amount===null?'غير مالي':'المطلوب <strong>'+bd(r.amount)+'</strong>'}</span>
    ${requestInfo(c,r)}</div>`;
  if(d||review){
    const result=d||v.review;
    return heading+`<div class="decision-record ${review?'to-confirm':''}">
      <div class="row"><strong>${Judge.modes[result.mode]}</strong>
       ${result.accepted!=null?`<strong class="awarded">${bd(result.accepted)}</strong>`:''}</div>
      <p class="wrap">سبب قرار القاضي · ${esc(result.reason||'لم يُذكر سبب')}</p>
      ${d?`<small>${esc(d.judge)} · ${number(stamp(d.at))}</small>`:
        `<p class="muted">سيُعتمد هذا الطلب وحده. لا يمكن تعديل القرار بعد الاعتماد.</p>
        <div class="decision-buttons">${button('confirmRequest','اعتماد القرار','check',result.mode==='reject'?'btn danger':'btn primary')}
        ${button('editRequest','تعديل القرار','edit')}</div>`}
    </div><p class="request-error" role="alert"></p>`;
  }
  const modes=r.amount===null?['yes','reject']:['full','change','reject'];
  const required=['reject','change'].includes(v.mode);
  return heading+`<fieldset class="modes request-modes" aria-label="قرار القاضي في الطلب ${i+1}، ${esc(r.name)}">
    ${modes.map(key=>`<label class="${key}" title="${Judge.modes[key]}">
    <input type="radio" name="decision${i}" value="${key}" data-request-field="mode" aria-describedby="requestError${i}" ${v.mode===key?'checked':''}>
    ${icon(key==='change'?'edit':key==='reject'?'denied':'approved')}${key==='change'?'قبول بمبلغ معدّل':key==='reject'?'رفض':'قبول'}</label>`).join('')}
    </fieldset>
    <div class="decision-inputs">
      ${r.amount===null?'':`<label class="request-amount" ${v.mode==='change'?'':'hidden'}>المبلغ المعدّل (د.ب)
       <input data-request-field="value" dir="ltr" type="text" inputmode="decimal" value="${esc(v.value)}" placeholder="0.000" aria-describedby="requestError${i}"></label>`}
      <label class="judge-reason">سبب قرار القاضي <span class="reason-needed">${required?'(مطلوب)':v.mode?'(اختياري)':''}</span>
        <textarea data-request-field="reason" rows="1" maxlength="1500" placeholder="اكتب السبب هنا…" aria-describedby="requestError${i}" ${required?'required':''}>${esc(v.reason)}</textarea></label>
      ${button('reviewRequest','مراجعة القرار','','btn review-request')}
    </div>
    <p class="request-error" id="requestError${i}" role="alert"></p>`;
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
    v.review=Judge.decision(c,r,v);
    redrawRequest(ctx,'[data-action=editRequest]');
  }catch(err){
    const key=!v.mode?'mode':err.message.includes('سبب')?'reason':'value';
    const field=row.querySelector('[data-request-field="'+key+'"]');
    row.querySelector('.request-error').textContent=err.message;
    if(field){field.setAttribute('aria-invalid','true');field.focus();}
  }
}
async function confirmRequest(b){
  const ctx=rowContext(b),{c,i,row,r,v}=ctx;
  if(saving || !v.review || findDecision(c,r))return;
  const d=Judge.decision(c,r,v);
  saving=true;b.disabled=true;
  try{
    if(!temporary)await storage.decide(d);
    local.decisions.push(d);
    merge();
    requestEdits.delete(r.id);
    redrawRequest(ctx);
    $('#requestSummary').innerHTML=requestTotals(current());
    header();channel?.postMessage('decision');
    toast('تم اعتماد القرار التجريبي على الطلب '+(i+1)+' فقط.');
  }catch(err){
    // Reload decisions only. Never replace the revision belonging to an open judgement.
    try {
      local.decisions=(await storage.load()).decisions;
      merge();
      if(findDecision(current(),current().requests[i])){
        requestEdits.delete(r.id);redrawRequest(ctx);
        $('#requestSummary').innerHTML=requestTotals(current());
        header();
      }
    }catch{}
    row.querySelector('.request-error').textContent=err.message;
  }finally{saving=false;b.disabled=false;}
}
const requestActions={
  jumpRequests:()=>{if(modal.open)modal.close();const panel=$('#requestDesk');panel.focus({preventScroll:true});panel.scrollIntoView({block:'start'});},
  reviewRequest,confirmRequest,
  editRequest:b=>{
    const ctx=rowContext(b);
    delete ctx.v.review;
    redrawRequest(ctx,'input:checked');
  }
};
