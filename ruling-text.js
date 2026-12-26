'use strict';
// Store the last accepted automatic wording alongside the judge's text. This also
// detects changes to the decisions made while a saved draft was closed.
let proposedText='';
function composeRuling(c){
  let heading='',hearing='';
  if(c.route==='civil' && edit.mode==='N'){
    heading='حكمت المحكمة بحكم غير نهائي';
    if(edit.next)hearing='وحُدّدت الجلسة التالية بتاريخ '+dateText(edit.next)+(edit.time?' الساعة '+edit.time:'')+'.';
  }else if(c.route==='correction'){
    heading='قررت المحكمة بشأن '+(edit.original?'الحكم الأصلي رقم '+edit.original:'طلب التصحيح');
    if(edit.mode)heading+=edit.mode==='C'?' تصحيح الخطأ المادي':' رفض التصحيح';
  }else if(c.route==='cassation'){
    heading='قررت محكمة التمييز'+(edit.mode?' '+editorLabel():'');
  }
  return Judge.ruling(c,c.requests.map(r=>findDecision(c,r)),{brief:edit.template==='brief',heading,hearing});
}
const rulingNeedsReview=()=>!!proposedText && proposedText!==edit.rulingSource;
function syncRuling(c,gate) {
  proposedText='';
  if(edit.stage!=='issued' && !gate.blocked){
    proposedText=composeRuling(c);
    if(proposedText){
      if(edit.stage==='new'&&!edit.template)edit.template='base';
      // A pre-existing draft with no baseline may contain manual text. Never replace it silently.
      if(edit.text===edit.rulingSource || (!edit.text && edit.rulingSource==null) || edit.text===proposedText){
        if(edit.stage!=='new' && edit.rulingSource!==proposedText)dirty=true;
        edit.text=edit.rulingSource=proposedText;
      }
    }
  }
  const field=$('#rulingText');
  if(field.value!==edit.text)field.value=edit.text;
  $('[data-field=template]').value=edit.template;
  if(edit.stage==='issued')return;
  const review=$('#rulingReview');
  review.hidden=!rulingNeedsReview();
  $('#proposedRuling').textContent=review.hidden?'':proposedText;
  updateRulingNote();
}
function updateRulingNote(){
  const note=$('#rulingNote');
  const manual=edit.text!==edit.rulingSource;
  note.hidden=!proposedText||rulingNeedsReview();
  const message=manual?'عدّلت المنطوق يدويًا. راجع النص قبل الحفظ.':
    'أُعدّ النص تلقائيًا من قرارات الطلبات وأسبابها. يمكنك تعديله هنا.';
  if(!note.hidden && note.textContent!==message)note.textContent=message;
  const reset=$('[data-action=generate]');
  if(reset)reset.hidden=rulingNeedsReview();
}
function rulingEditor(noun){
  const issued=edit.stage==='issued';
  return `<div class="row draft-header"><h3><label for="rulingText">منطوق ${noun}</label></h3>
    ${issued?'':button('generate','إعادة إنشاء النص','history','link')}</div>
    <p id="rulingNote" class="ruling-note" role="status" hidden></p>
    <textarea id="rulingText" data-field="text" aria-label="منطوق ${noun}" aria-describedby="rulingNote" placeholder="يظهر المنطوق هنا بعد اعتماد جميع الطلبات." rows="10" ${issued?'readonly':''}>${esc(edit.text)}</textarea>
    ${issued?'':`<section id="rulingReview" class="ruling-review" hidden aria-labelledby="reviewHeading">
      <h3 id="reviewHeading">مراجعة المنطوق</h3>
      <p role="status">احتفظنا بنصك أعلاه. قارنه بالنص المقترح وفق آخر القرارات، ثم اختر النص الذي تريد حفظه.</p>
      <div class="wrap" id="proposedRuling" tabindex="0" aria-label="النص المقترح"></div>
      <div class="decision-buttons">
        ${button('useProposal','استبدال نصي بالمقترح','history','btn')}
        ${button('keepWording','راجعت النص وأُبقي صياغتي','check','btn')}
      </div>
    </section>`}`;
}
function acceptWording(useProposal){
  if(!proposedText||edit.stage==='issued'||judgementGate(current()).blocked)return;
  if(useProposal && edit.text && edit.text!==proposedText &&
    !window.confirm('سيحل النص المقترح محل صياغتك الحالية. هل تريد استبدالها؟'))return;
  if(useProposal)edit.text=proposedText;
  edit.rulingSource=proposedText;
  dirty=true;
  $('#editorError').textContent='';
  refreshFlow(current());
  $('#rulingText').focus();
}
