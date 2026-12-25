'use strict';
const storage = (() => {
  let db;
  function connect() {
    return new Promise((resolve,reject)=>{
      const task=indexedDB.open('civil-judge-demo-v1',2);
      task.onupgradeneeded=()=>{
        if(!task.result.objectStoreNames.contains('cases')) task.result.createObjectStore('cases',{keyPath:'id'});
        if(!task.result.objectStoreNames.contains('decisions')) task.result.createObjectStore('decisions',{keyPath:['caseId','requestId']});
        task.result.createObjectStore('workflow',{keyPath:'id'});
      };
      task.onsuccess=()=>{db=task.result;db.onversionchange=()=>db.close();resolve();};
      task.onerror=task.onblocked=()=>reject(Error('تعذر فتح السجل المحلي.'));
    });
  }
  async function load() {
    if(!db) await connect();
    return new Promise((resolve,reject)=>{
      const tx=db.transaction(['cases','decisions','workflow'],'readonly');
      const cases=tx.objectStore('cases').getAll();
      const decisions=tx.objectStore('decisions').getAll();
      const steps=tx.objectStore('workflow').getAll();
      tx.oncomplete=()=>resolve({cases:cases.result,decisions:decisions.result,steps:steps.result});
      tx.onabort=()=>reject(Error('تعذرت قراءة السجل المحلي.'));
    });
  }
  function insert(store,data) {
    return new Promise((resolve,reject)=>{
      const tx=db.transaction(store,'readwrite');
      tx.objectStore(store).add(data);
      tx.oncomplete=resolve;
      tx.onabort=()=>{
        const message='سبق استيراد هذه الدعوى. لم تُستبدل النسخة المحفوظة أو قراراتها.';
        reject(Error(tx.error?.name==='ConstraintError'?message:'تعذر الحفظ المحلي. تحقق من مساحة المتصفح وأعد المحاولة.'));
      };
    });
  }
  // Reading from Open New Case is explicit. Never create or upgrade its database.
  async function filings() {
    const name='bahrain-lawsuit-prototype-v1';
    if(!indexedDB.databases) throw Error('هذا المتصفح لا يتيح البحث المحلي. استخدم ملف JSON.');
    if(!(await indexedDB.databases()).some(item=>item.name===name)) return [];
    return new Promise((resolve,reject)=>{
      const task=indexedDB.open(name);
      task.onupgradeneeded=()=>task.transaction.abort();
      const fail=()=>reject(Error('تعذرت قراءة سجلات «رفع دعوى». جرّب استيراد ملف.'));
      task.onerror=task.onblocked=fail;
      task.onsuccess=()=>{
        const source=task.result;
        if(!source.objectStoreNames.contains('drafts')) {source.close();fail();return;}
        const tx=source.transaction('drafts','readonly');
        const cursor=tx.objectStore('drafts').openCursor();
        const result=[];
        cursor.onsuccess=()=>{
          const current=cursor.result;
          if(!current) return;
          const d=current.value;
          if(d.status==='registered' && d.subtopics?.length) {
            try {result.push(Judge.registered(d));}
            catch(err) {result.push({error:err.message});}
          }
          current.continue();
        };
        tx.onabort=fail;
        tx.oncomplete=()=>resolve(result);
        source.close();
      };
    });
  }
  // Both paths serialize on the same two stores. A stale tab cannot change a final ruling's requests.
  function decide(next,route) {
    return new Promise((resolve,reject)=>{
      const tx=db.transaction(['decisions','workflow'],'readwrite');
      const records=tx.objectStore('decisions');
      const step=tx.objectStore('workflow').get(next.caseId);
      const read=records.get([next.caseId,next.requestId]);
      let message='تعذّر حفظ القرار محليًا.';
      read.onsuccess=()=>{
        if(Judge.finalRuling(route,step.result?.judgement)){
          message='صدر الحكم النهائي في نافذة أخرى. لم يُحفظ التغيير.';
        }else if(Judge.revision(read.result)!==next.revision-1){
          message=next.history.length===0?'سبق اعتماد هذا الطلب في نافذة أخرى. لم يُستبدل القرار.':'تغيّر قرار الطلب في نافذة أخرى. راجع آخر نسخة.';
        }else{
          records.put(next);return;
        }
        tx.abort();
      };
      tx.oncomplete=resolve;
      tx.onabort=()=>reject(Error(message));
    });
  }
  function change(data,expected=[]) {
    return new Promise((resolve,reject)=>{
      const tx=db.transaction(['workflow','decisions'],'readwrite'),s=tx.objectStore('workflow');
      const read=s.get(data.id);
      let stale=false;
      read.onsuccess=()=>{
        if((read.result?.revision||0)!==data.revision-1 || read.result?.judgement?.stage==='issued' && data.judgement?.stage!=='issued') {
          stale=true;tx.abort();return;
        }
        for(const [requestId,revision] of expected){
          const record=tx.objectStore('decisions').get([data.id,requestId]);
          record.onsuccess=()=>{
            if(!stale && Judge.revision(record.result)!==revision){stale=true;tx.abort();}
          };
        }
        s.put(data);
      };
      tx.oncomplete=resolve;
      tx.onabort=()=>reject(Error(stale?'تغيّر الملف في نافذة أخرى. أعد تحميل الصفحة قبل المتابعة.':'تعذّر حفظ التعديل محليًا.'));
    });
  }
  return {load,filings,change,addCase:c=>insert('cases',c),decide};
})();
