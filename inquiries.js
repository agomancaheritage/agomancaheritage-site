'use strict';
// Moduli inviati tramite Web3Forms: le richieste arrivano per email a agomancaheritage@gmail.com.
// Per cambiare servizio basta modificare FORM_ENDPOINT / FORM_ACCESS_KEY (e il formato della risposta più sotto).
const FORM_ENDPOINT='https://api.web3forms.com/submit';
const FORM_ACCESS_KEY='3972e255-1f51-4253-a932-0529682fcdbf'; // chiave pubblica, si può tenere nel codice
// Nell'email le scelte arrivano in italiano e per esteso (non come codici).
const EMAIL_LABELS={name:'Nome',email:'email',version:'Versione',format:'Formato',paper:'Carta',use:'Utilizzo',country:'Paese di consegna',type:'Tipo di richiesta',message:'Messaggio',consent:'Consenso',language:'Lingua del sito',source:'Provenienza',request_id:'ID richiesta',informativa:'Informativa accettata'};
function readable(form,data){
 const it=(typeof translations!=='undefined'&&translations.it)||{};
 const out={};
 for(const [key,value] of Object.entries(data)){
  let v=value;
  const field=form.elements.namedItem(key);
  if(field&&field.tagName==='SELECT'&&value!==''){const opt=[...field.options].find(o=>o.value===value);if(opt)v=(opt.dataset.i18n&&it[opt.dataset.i18n])||opt.textContent.trim();}
  if(key==='consent')v=value?'Sì':'No';
  if(key==='language')v=({it:'Italiano',en:'Inglese'})[value]||value;
  out[EMAIL_LABELS[key]||key]=(v===''||v==null)?'—':String(v).replace(/<[^>]*>/g,'');
 }
 return out;
}
document.querySelectorAll('form.inquiry').forEach(form=>{
 let lastPayload='',requestId='';
 form.addEventListener('submit',async event=>{
  event.preventDefault();if(!form.reportValidity())return;
  const button=form.querySelector('button[type=submit]');if(button.disabled)return;
  const status=form.querySelector('.form-status'),data=Object.fromEntries(new FormData(form));data.language=document.documentElement.lang;
  if(form.dataset.kind==='prints'&&printSource)data.source=printSource;
  const payload=JSON.stringify(data);
  if(payload!==lastPayload){requestId=crypto.randomUUID?crypto.randomUUID():Array.from(crypto.getRandomValues(new Uint8Array(18)),x=>x.toString(16).padStart(2,'0')).join('');lastPayload=payload;}
  data.request_id=requestId;button.disabled=true;status.textContent=t('sending');
  const abort=new AbortController(),timer=setTimeout(()=>abort.abort(),12000);
  try{
   const botcheck=data.website||'';
   if(botcheck){form.reset();status.textContent=t(form.dataset.kind==='prints'?'printOk':'contactOk');return;}
   delete data.website;
   if(form.dataset.kind==='prints')data.informativa='2026-12-12';
   const kindLabel=form.dataset.kind==='prints'?'Interesse stampe':'Contatto dal sito';
   const body=Object.assign({access_key:FORM_ACCESS_KEY,botcheck,subject:`[agomancaheritage.com] ${kindLabel} — ${data.name||''}`,from_name:'agomancaheritage.com',replyto:data.email,Modulo:form.dataset.kind==='prints'?'Interesse stampe':'Contatto',Inviato:new Date().toLocaleString('it-IT',{timeZone:'Europe/Rome'})},readable(form,data));
   const response=await fetch(FORM_ENDPOINT,{method:'POST',headers:{'Content-Type':'application/json',Accept:'application/json'},body:JSON.stringify(body),signal:abort.signal});const result=await response.json();
   if(!response.ok||String(result.success)!=='true'){status.textContent=t(response.status===429?'formLimit':'formFail');return;}
   form.reset();lastPayload='';requestId='';status.textContent=t(form.dataset.kind==='prints'?'printOk':'contactOk');
  }catch{status.textContent=t('formFail');}finally{clearTimeout(timer);button.disabled=false;}
 });
});

// Accept only known attribution labels from campaign links.
const params=new URLSearchParams(location.search);
const source=params.get('utm_source');
const printSource=['instagram','linkedin','shopify'].includes(source)?source:'';
const printForm=document.querySelector('form[data-kind="prints"]');
if(printForm){
 for(const key of ['version','format','paper']){
  const field=printForm.elements.namedItem(key);
  let value=params.get(key);
  if(key==='format')value=({fuji_giant:'size_1316',rag_giant:'size_1645'})[value]||value;
  if(key==='paper')value=({fine_art:'rag'})[value]||value;
  if(field&&value&&Array.from(field.options).some(option=>option.value===value))field.value=value;
 }
}
