'use strict';
const storage = (() => {
  let db;
  const conflict = 'سبق اعتماد هذا الطلب في نافذة أخرى. تم تحديث الملف دون استبدال القرار.';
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
        const message=store==='decisions'?conflict:'سبق استيراد هذه الدعوى. لم تُستبدل النسخة المحفوظة أو قراراتها.';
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
  function change(data) {
    return new Promise((resolve,reject)=>{
      const tx=db.transaction('workflow','readwrite'),s=tx.objectStore('workflow');
      const read=s.get(data.id);
      let stale=false;
      read.onsuccess=()=>{
        if((read.result?.revision||0)!==data.revision-1 || read.result?.judgement?.stage==='issued' && data.judgement?.stage!=='issued') {
          stale=true;tx.abort();return;
        }
        s.put(data);
      };
      tx.oncomplete=resolve;
      tx.onabort=()=>reject(Error(stale?'تغيّر الملف في نافذة أخرى. أعد تحميل الصفحة قبل المتابعة.':'تعذّر حفظ التعديل محليًا.'));
    });
  }
  return {load,filings,change,addCase:c=>insert('cases',c),decide:d=>insert('decisions',d)};
})();
