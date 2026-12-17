const test=require('node:test'),assert=require('node:assert/strict');
for(const f of ['ledger','language','finance'])require('./dist/'+f+'.js');
const a=Tallyleaf.answer;
for(const q of ['October sales except Whitefield','October sales excluding Whitefield','October sales apart from Whitefield','October sales other than Whitefield'])test(q,()=>assert.equal(a(q).amount,'₹1,40,45,518.00'));
for(const q of ['Sales on 2026-10-00','Sales on 31 November','Sales on 2026-11-31','Sales on 32 October'])test(q,()=>assert.ok(a(q).error));
for(const q of ['How much paid to V014?','How much have we paid vendor V014?','Payments to V014'])test(q,()=>assert.equal(a(q).amount,'₹2,83,689.00'));
test('Growth vs combined totals',()=>{
 assert.equal(a('Zomato sales growth September to October').amount,'9.88%');
 assert.equal(a('Zomato sales growth October to November').amount,'-6.17%');
 assert.ok(a('sales growth October').error);
 assert.equal(a('Zomato sales September and October').amount,'₹55,07,916.00');
});
test('Bank follow-ups retain and reset filters',()=>{
 let r=a('Rent in October');r=a('What about November?',r.state);
 assert.equal(r.title,'Rent · Withdrawals');assert.equal(r.amount,'₹18,45,000.00');
 assert.equal(a('Show total bank balance',r.state).title,'Closing bank balance');
 r=a('Bank deposits in October');assert.equal(a('And November?',r.state).title,'Deposits');
});
test('Part payments, date filters and exclusions are reflected in sources',()=>{
 for(const q of ['Only part paid vendors','Unpaid vendors in October','November sales without Koramangala']){
 const r=a(q);assert.ok(!r.error,r.error);
 const data=r.sources[0].rows;
 if(q.includes('part paid'))assert.ok(data.every(x=>x.status==='Part paid'));
 if(q.includes('October'))assert.ok(data.every(x=>x.date.startsWith('2026-10')));
 if(q.includes('without'))assert.ok(data.every(x=>x.outlet!=='Koramangala'));
 }
});
test('Unknown exclusion and threshold require clarification',()=>{
 assert.ok(a('sales except Atlantis').error);
 assert.ok(a('vendors above 100000').error);
});
test('Original workbook and app controls match',()=>{
 const total=LEDGER.sales.filter(r=>r.date.startsWith('2026-10')&&r.outlet!=='Whitefield').reduce((s,r)=>s+r.net,0);
 assert.equal(a('October sales except Whitefield').amount,Tallyleaf.money(total));
});
