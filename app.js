const STORE_KEY = 'westlakeBusinessManager.v1';
const $ = s => document.querySelector(s);
const $$ = s => Array.from(document.querySelectorAll(s));
const money = n => (Number(n)||0).toLocaleString(undefined,{style:'currency',currency:'USD'});
const today = () => new Date().toISOString().slice(0,10);
const addDays = (date, days) => { const d = new Date(date+'T00:00:00'); d.setDate(d.getDate()+Number(days||0)); return d.toISOString().slice(0,10); };
const uid = p => `${p}_${Date.now()}_${Math.random().toString(36).slice(2,8)}`;

let db = load();
function defaultDb(){return {settings:{bizName:'Westlake Tree Experts',bizPhone:'(610) 291-1176',bizEmail:'bwestlake@business.com',bizAddress:'30 Ivy Ln, Douglassville PA 19464',taxRate:0,dueDays:30},customers:[],records:[],payments:[],archives:[]};}
function load(){try{return JSON.parse(localStorage.getItem(STORE_KEY)) || defaultDb();}catch{return defaultDb();}}
function save(){localStorage.setItem(STORE_KEY, JSON.stringify(db)); renderAll();}
function yearOf(date){return String(new Date((date||today())+'T00:00:00').getFullYear());}
function recordNo(type){const y=new Date().getFullYear(); const count=db.records.filter(r=>yearOf(r.issueDate)==String(y)&&r.type===type).length+1; return `${type==='invoice'?'INV':'EST'}-${y}-${String(count).padStart(4,'0')}`;}
function customer(id){return db.customers.find(c=>c.id===id)||{};}
function record(id){return db.records.find(r=>r.id===id);}
function recordPaid(id){return db.payments.filter(p=>p.invoiceId===id).reduce((s,p)=>s+Number(p.amount||0),0);}
function calcTotal(r){const subtotal=(r.items||[]).reduce((s,i)=>s+(Number(i.qty)||0)*(Number(i.rate)||0),0); const tax=subtotal*(Number(r.taxRate||0)/100); return {subtotal,tax,total:subtotal+tax};}
function statusFor(r){ if(r.type==='invoice'){ const paid=recordPaid(r.id), total=calcTotal(r).total; if(paid>=total&&total>0) return 'Paid'; if(paid>0) return 'Partial'; if(r.dueDate && new Date(r.dueDate+'T23:59:59') < new Date() && !['Paid','Voided'].includes(r.status)) return 'Overdue'; } return r.status; }

function setTab(id){$$('.tab').forEach(b=>b.classList.toggle('active',b.dataset.tab===id)); $$('.panel').forEach(p=>p.classList.toggle('active-panel',p.id===id)); renderAll();}
$$('.tab').forEach(b=>b.addEventListener('click',()=>setTab(b.dataset.tab)));
$$('[data-go]').forEach(b=>b.addEventListener('click',()=>setTab(b.dataset.go)));

function buildRecordForm(form, type){
  form.innerHTML = $('#recordFormTemplate').innerHTML;
  form.dataset.type=type;
  const status = form.querySelector('.record-status');
  status.innerHTML = (type==='estimate' ? ['Draft','Sent','Approved','Converted','Voided'] : ['Draft','Sent','Paid','Partial','Overdue','Voided']).map(s=>`<option>${s}</option>`).join('');
  form.querySelector('.convert-record').style.display = type==='estimate' ? '' : 'none';
  form.querySelector('.record-issue-date').value = today();
  form.querySelector('.record-job-date').value = today();
  form.querySelector('.record-due-date').value = addDays(today(), db.settings.dueDays);
  form.querySelector('.record-tax').value = db.settings.taxRate;
  addLine(form,{desc:'',qty:1,rate:0});
  form.querySelector('.add-line').addEventListener('click',()=>addLine(form,{desc:'',qty:1,rate:0}));
  form.addEventListener('input',()=>updateTotals(form));
  form.querySelector('.record-customer').addEventListener('change',()=>{const c=customer(form.querySelector('.record-customer').value); if(c.address) form.querySelector('.record-address').value=c.address;});
  form.addEventListener('submit',e=>{e.preventDefault(); saveRecordFromForm(form,type);});
  form.querySelector('.preview-record').addEventListener('click',()=>previewRecord(collectRecord(form,type,true)));
  form.querySelector('.convert-record').addEventListener('click',()=>convertEstimate(form.querySelector('.record-id').value));
}
function addLine(form,item){
  const row=document.createElement('div'); row.className='line-row';
  row.innerHTML=`<label>Description<input class="li-desc" value="${escapeHtml(item.desc||'')}"></label><label>Qty<input class="li-qty" type="number" min="0" step="0.01" value="${item.qty??1}"></label><label>Rate<input class="li-rate" type="number" min="0" step="0.01" value="${item.rate??0}"></label><label>Total<input class="li-total" readonly></label><button type="button" class="danger">Remove</button>`;
  row.querySelector('button').addEventListener('click',()=>{row.remove(); updateTotals(form);});
  form.querySelector('.line-items').appendChild(row); updateTotals(form);
}
function updateTotals(form){
  form.querySelectorAll('.line-row').forEach(row=>row.querySelector('.li-total').value = money((Number(row.querySelector('.li-qty').value)||0)*(Number(row.querySelector('.li-rate').value)||0)));
  const temp=collectRecord(form,form.dataset.type,true); const t=calcTotal(temp);
  form.querySelector('.subtotal').textContent=money(t.subtotal); form.querySelector('.tax-total').textContent=money(t.tax); form.querySelector('.grand-total').textContent=money(t.total);
}
function collectRecord(form,type,temporary=false){
  return {id:form.querySelector('.record-id').value || (temporary?'preview':uid(type)), type, number: temporary?'PREVIEW':recordNo(type), customerId:form.querySelector('.record-customer').value, jobDate:form.querySelector('.record-job-date').value, issueDate:form.querySelector('.record-issue-date').value, dueDate:form.querySelector('.record-due-date').value, status:form.querySelector('.record-status').value, category:form.querySelector('.record-category').value, address:form.querySelector('.record-address').value, notes:form.querySelector('.record-notes').value, taxRate:Number(form.querySelector('.record-tax').value)||0, items:form.querySelectorAll('.line-row').length?Array.from(form.querySelectorAll('.line-row')).map(row=>({desc:row.querySelector('.li-desc').value,qty:Number(row.querySelector('.li-qty').value)||0,rate:Number(row.querySelector('.li-rate').value)||0})):[]};
}
function saveRecordFromForm(form,type){
  const r=collectRecord(form,type); const existing=db.records.findIndex(x=>x.id===r.id);
  if(existing>=0){r.number=db.records[existing].number; db.records[existing]=r;} else db.records.push(r);
  alert(`${type==='invoice'?'Invoice':'Estimate'} saved.`); clearRecordForm(form,type); save();
}
function clearRecordForm(form,type){buildRecordForm(form,type); populateCustomerSelects();}
function loadRecordToForm(id,targetType){const r=record(id); if(!r)return; const form=$(targetType==='estimate'?'#estimateForm':'#invoiceForm'); clearRecordForm(form,targetType); form.querySelector('.record-id').value=r.id; form.querySelector('.record-customer').value=r.customerId; form.querySelector('.record-job-date').value=r.jobDate; form.querySelector('.record-issue-date').value=r.issueDate; form.querySelector('.record-due-date').value=r.dueDate; form.querySelector('.record-status').value=r.status; form.querySelector('.record-category').value=r.category; form.querySelector('.record-address').value=r.address; form.querySelector('.record-notes').value=r.notes; form.querySelector('.record-tax').value=r.taxRate; form.querySelector('.line-items').innerHTML=''; (r.items||[]).forEach(i=>addLine(form,i)); setTab(targetType);}
function convertEstimate(id){const est=record(id); if(!est){alert('Save the estimate first, then convert it.');return;} const inv={...structuredClone(est),id:uid('invoice'),type:'invoice',number:recordNo('invoice'),status:'Draft',issueDate:today(),dueDate:addDays(today(),db.settings.dueDays)}; db.records.push(inv); est.status='Converted'; save(); alert(`Converted to invoice ${inv.number}`); loadRecordToForm(inv.id,'invoice');}

function renderCustomers(){
  const q=($('#customerSearch').value||'').toLowerCase(); const list=$('#customerList'); list.innerHTML='';
  db.customers.filter(c=>[c.name,c.phone,c.email,c.address].join(' ').toLowerCase().includes(q)).forEach(c=>{const el=document.createElement('div'); el.className='item'; el.innerHTML=`<h3>${escapeHtml(c.name)}</h3><p>${escapeHtml(c.phone||'')} ${escapeHtml(c.email||'')}</p><p>${escapeHtml(c.address||'')}</p><p>Marketing: ${c.marketing?'Yes':'No'}</p><div class="item-actions"><button data-edit>Edit</button><button data-history>History</button><button class="danger" data-delete>Delete</button></div>`; el.querySelector('[data-edit]').onclick=()=>editCustomer(c.id); el.querySelector('[data-history]').onclick=()=>{setTab('records'); $('#recordSearch').value=c.name; renderRecords();}; el.querySelector('[data-delete]').onclick=()=>{if(confirm('Delete this customer? Records will stay saved.')){db.customers=db.customers.filter(x=>x.id!==c.id); save();}}; list.appendChild(el);});
}
function editCustomer(id){const c=customer(id); $('#customerId').value=c.id; $('#customerName').value=c.name||''; $('#customerPhone').value=c.phone||''; $('#customerEmail').value=c.email||''; $('#customerAddress').value=c.address||''; $('#customerNotes').value=c.notes||''; $('#customerMarketing').checked=!!c.marketing; window.scrollTo(0,0);}
$('#customerForm').addEventListener('submit',e=>{e.preventDefault(); const id=$('#customerId').value||uid('customer'); const c={id,name:$('#customerName').value.trim(),phone:$('#customerPhone').value,email:$('#customerEmail').value,address:$('#customerAddress').value,notes:$('#customerNotes').value,marketing:$('#customerMarketing').checked}; const i=db.customers.findIndex(x=>x.id===id); if(i>=0)db.customers[i]=c; else db.customers.push(c); e.target.reset(); $('#customerId').value=''; save();});
$('#clearCustomerBtn').onclick=()=>{$('#customerForm').reset();$('#customerId').value='';}; $('#newCustomerBtn').onclick=$('#clearCustomerBtn').onclick; $('#customerSearch').addEventListener('input',renderCustomers);

function renderRecords(){
  const type=$('#recordTypeFilter').value, st=$('#recordStatusFilter').value, q=($('#recordSearch').value||'').toLowerCase(); const list=$('#recordList'); list.innerHTML='';
  db.records.slice().reverse().filter(r=>(type==='all'||r.type===type)&&(st==='all'||statusFor(r)===st)&&`${r.number} ${customer(r.customerId).name||''} ${r.category} ${r.address}`.toLowerCase().includes(q)).forEach(r=>{
    const t=calcTotal(r), paid=recordPaid(r.id), c=customer(r.customerId); const el=document.createElement('div'); el.className='item';
    el.innerHTML=`<h3>${r.number} — ${escapeHtml(c.name||'No customer')}</h3><p>${r.type.toUpperCase()} • ${statusFor(r)} • ${r.issueDate} • ${escapeHtml(r.category||'')}</p><p>Total ${money(t.total)} • Paid ${money(paid)} • Balance ${money(Math.max(t.total-paid,0))}</p><div class="item-actions"><button data-preview>Preview</button><button data-edit>Edit</button>${r.type==='estimate'?'<button data-convert>Convert</button>':''}<button class="danger" data-delete>Delete</button></div>`;
    el.querySelector('[data-preview]').onclick=()=>previewRecord(r); el.querySelector('[data-edit]').onclick=()=>loadRecordToForm(r.id,r.type); if(r.type==='estimate')el.querySelector('[data-convert]').onclick=()=>convertEstimate(r.id); el.querySelector('[data-delete]').onclick=()=>{if(confirm('Delete this record and related payments?')){db.records=db.records.filter(x=>x.id!==r.id); db.payments=db.payments.filter(p=>p.invoiceId!==r.id); save();}}; list.appendChild(el);
  });
}
['recordTypeFilter','recordStatusFilter','recordSearch'].forEach(id=>$('#'+id).addEventListener('input',renderRecords));
function renderRecent(){const list=$('#recentRecords'); list.innerHTML=''; db.records.slice(-5).reverse().forEach(r=>{const el=document.createElement('div'); el.className='item'; el.innerHTML=`<h3>${r.number}</h3><p>${escapeHtml(customer(r.customerId).name||'No customer')} • ${statusFor(r)} • ${money(calcTotal(r).total)}</p>`; list.appendChild(el);});}

function renderPayments(){const sel=$('#paymentInvoice'); sel.innerHTML='<option value="">Choose invoice</option>'+db.records.filter(r=>r.type==='invoice').map(r=>`<option value="${r.id}">${r.number} — ${escapeHtml(customer(r.customerId).name||'No customer')} — Balance ${money(Math.max(calcTotal(r).total-recordPaid(r.id),0))}</option>`).join(''); const list=$('#paymentList'); list.innerHTML=''; db.payments.slice().reverse().forEach(p=>{const r=record(p.invoiceId)||{}; const el=document.createElement('div'); el.className='item'; el.innerHTML=`<h3>${money(p.amount)} — ${escapeHtml(p.method)}</h3><p>${p.date} • ${r.number||'Deleted invoice'} • ${escapeHtml(p.notes||'')}</p><div class="item-actions"><button class="danger">Delete</button></div>`; el.querySelector('button').onclick=()=>{if(confirm('Delete payment?')){db.payments=db.payments.filter(x=>x.id!==p.id); save();}}; list.appendChild(el);});}
$('#paymentForm').addEventListener('submit',e=>{e.preventDefault(); db.payments.push({id:uid('payment'),invoiceId:$('#paymentInvoice').value,date:$('#paymentDate').value,amount:Number($('#paymentAmount').value)||0,method:$('#paymentMethod').value,notes:$('#paymentNotes').value}); e.target.reset(); $('#paymentDate').value=today(); save();});

function report(year){const invoices=db.records.filter(r=>r.type==='invoice'&&yearOf(r.issueDate)===String(year)); const payments=db.payments.filter(p=>yearOf(p.date)===String(year)); const billed=invoices.reduce((s,r)=>s+calcTotal(r).total,0), tax=invoices.reduce((s,r)=>s+calcTotal(r).tax,0), paid=payments.reduce((s,p)=>s+Number(p.amount||0),0); const methods={}; payments.forEach(p=>methods[p.method]=(methods[p.method]||0)+Number(p.amount||0)); return {billed,paid,outstanding:Math.max(billed-paid,0),tax,methods,invoices,payments};}
function renderReports(){const years=[...new Set([...db.records.map(r=>yearOf(r.issueDate)),...db.payments.map(p=>yearOf(p.date)),String(new Date().getFullYear())])].sort().reverse(); $('#reportYear').innerHTML=years.map(y=>`<option>${y}</option>`).join(''); const y=$('#reportYear').value||years[0]; const r=report(y); $('#repBilled').textContent=money(r.billed); $('#repPaid').textContent=money(r.paid); $('#repOutstanding').textContent=money(r.outstanding); $('#repTax').textContent=money(r.tax); $('#methodReport').innerHTML=Object.entries(r.methods).map(([k,v])=>`<p><strong>${escapeHtml(k)}:</strong> ${money(v)}</p>`).join('')||'<p>No payments.</p>'; $('#archiveList').innerHTML=db.archives.slice().reverse().map(a=>`<div class="item"><h3>${a.year} Archive</h3><p>Billed ${money(a.summary.billed)} • Paid ${money(a.summary.paid)} • Created ${a.createdAt.slice(0,10)}</p></div>`).join('')||'<p>No year archives yet.</p>';}
$('#reportYear').addEventListener('change',renderReports);
$('#archiveYearBtn').onclick=()=>{const y=$('#reportYear').value||String(new Date().getFullYear()); if(!confirm(`Create locked year-end archive for ${y}?`))return; const summary=report(y); db.archives=db.archives.filter(a=>a.year!==y); db.archives.push({id:uid('archive'),year:y,createdAt:new Date().toISOString(),summary,records:summary.invoices,payments:summary.payments}); save(); alert(`${y} archive saved.`);};
$('#exportCsvBtn').onclick=()=>{const y=$('#reportYear').value; const rows=[['Number','Type','Customer','Issue Date','Job Date','Status','Category','Subtotal','Tax','Total','Paid','Balance']]; db.records.filter(r=>yearOf(r.issueDate)===String(y)).forEach(r=>{const t=calcTotal(r), paid=recordPaid(r.id); rows.push([r.number,r.type,customer(r.customerId).name||'',r.issueDate,r.jobDate,statusFor(r),r.category,t.subtotal,t.tax,t.total,paid,Math.max(t.total-paid,0)]);}); download(`westlake-${y}-records.csv`, toCsv(rows), 'text/csv');};
$('#exportMarketingBtn').onclick=()=>{const rows=[['Name','Email','Phone','Address']]; db.customers.filter(c=>c.marketing&&c.email).forEach(c=>rows.push([c.name,c.email,c.phone,c.address])); download('westlake-marketing-emails.csv',toCsv(rows),'text/csv');};
function toCsv(rows){return rows.map(r=>r.map(x=>`"${String(x??'').replaceAll('"','""')}"`).join(',')).join('\n');}
function download(name,content,type){const a=document.createElement('a'); a.href=URL.createObjectURL(new Blob([content],{type})); a.download=name; a.click(); URL.revokeObjectURL(a.href);}

function renderDashboard(){const y=new Date().getFullYear(); const r=report(y); $('#dashPaid').textContent=money(r.paid); $('#dashBilled').textContent=money(r.billed); $('#dashOutstanding').textContent=money(r.outstanding); $('#dashCustomers').textContent=db.customers.length;}
function populateCustomerSelects(){const opts='<option value="">Choose customer</option>'+db.customers.map(c=>`<option value="${c.id}">${escapeHtml(c.name)}</option>`).join(''); $$('.record-customer').forEach(s=>s.innerHTML=opts);}
function renderSettings(){Object.entries(db.settings).forEach(([k,v])=>{const el=$('#'+k); if(el)el.value=v;});}
$('#settingsForm').addEventListener('submit',e=>{e.preventDefault(); db.settings={bizName:$('#bizName').value,bizPhone:$('#bizPhone').value,bizEmail:$('#bizEmail').value,bizAddress:$('#bizAddress').value,taxRate:Number($('#taxRate').value)||0,dueDays:Number($('#dueDays').value)||0}; save(); alert('Settings saved.');});
$('#resetDemoBtn').onclick=()=>{if(confirm('This clears all saved app data on this device. Continue?')){db=defaultDb(); save();}};

function previewRecord(r){const c=customer(r.customerId), t=calcTotal(r), paid=recordPaid(r.id); $('#previewContent').innerHTML=`<div class="invoice-preview"><header><div><h2>${escapeHtml(db.settings.bizName)}</h2><p>${escapeHtml(db.settings.bizPhone)}<br>${escapeHtml(db.settings.bizEmail)}<br>${escapeHtml(db.settings.bizAddress)}</p></div><div><h2>${r.type==='estimate'?'ESTIMATE':'INVOICE'}</h2><p><strong>${r.number}</strong><br>Issue: ${r.issueDate}<br>Due: ${r.dueDate||''}</p></div></header><section><h3>Bill To</h3><p>${escapeHtml(c.name||'')}<br>${escapeHtml(c.address||r.address||'')}<br>${escapeHtml(c.phone||'')} ${escapeHtml(c.email||'')}</p></section><table><thead><tr><th>Description</th><th>Qty</th><th>Rate</th><th class="right">Total</th></tr></thead><tbody>${(r.items||[]).map(i=>`<tr><td>${escapeHtml(i.desc)}</td><td>${i.qty}</td><td>${money(i.rate)}</td><td class="right">${money(i.qty*i.rate)}</td></tr>`).join('')}</tbody></table><p>${escapeHtml(r.notes||'')}</p><div class="totals"><p>Subtotal: <strong>${money(t.subtotal)}</strong></p><p>Tax: <strong>${money(t.tax)}</strong></p><p>Total: <strong>${money(t.total)}</strong></p><p>Paid: <strong>${money(paid)}</strong></p><p>Balance: <strong>${money(Math.max(t.total-paid,0))}</strong></p></div></div>`; $('#previewDialog').showModal();}
$('#closePreviewBtn').onclick=()=>$('#previewDialog').close(); $('#printPreviewBtn').onclick=()=>window.print(); $('#printBtn').onclick=()=>window.print();
$('#backupBtn').onclick=()=>download(`westlake-backup-${today()}.json`,JSON.stringify(db,null,2),'application/json');
$('#restoreInput').addEventListener('change',e=>{const f=e.target.files[0]; if(!f)return; const reader=new FileReader(); reader.onload=()=>{try{const data=JSON.parse(reader.result); if(!data.customers||!data.records)throw new Error(); db=data; save(); alert('Backup imported.');}catch{alert('Invalid backup file.');}}; reader.readAsText(f);});
$('#clearEstimateBtn').onclick=()=>clearRecordForm($('#estimateForm'),'estimate'); $('#clearInvoiceBtn').onclick=()=>clearRecordForm($('#invoiceForm'),'invoice');
function escapeHtml(s){return String(s??'').replace(/[&<>"]/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[m]));}
function renderAll(){populateCustomerSelects(); renderCustomers(); renderRecords(); renderPayments(); renderReports(); renderDashboard(); renderRecent(); renderSettings();}
buildRecordForm($('#estimateForm'),'estimate'); buildRecordForm($('#invoiceForm'),'invoice'); $('#paymentDate').value=today(); renderAll();
