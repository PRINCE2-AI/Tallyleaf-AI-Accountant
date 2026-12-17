const {DatabaseSync}=require('node:sqlite'),test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
for(const f of ['ledger','language','finance'])require('./dist/'+f+'.js');
const sqlite=new DatabaseSync(':memory:');
sqlite.exec(fs.readFileSync('drizzle/0000_telegram.sql','utf8').replaceAll('--> statement-breakpoint',''));
function statement(sql,args=[]){return {bind(...p){return statement(sql,p)},async first(){return sqlite.prepare(sql).get(...args)||null},async run(){return sqlite.prepare(sql).run(...args)}}}
const env={DB:{prepare:statement,batch:s=>Promise.all(s.map(x=>x.run()))},TELEGRAM_BOT_TOKEN:'mock',TELEGRAM_WEBHOOK_SECRET:'test'};
const req=(id,text,chat=1,secret='test')=>new Request('https://example.test/telegram',{method:'POST',headers:{'X-Telegram-Bot-Api-Secret-Token':secret,'content-type':'application/json'},body:JSON.stringify({update_id:id,message:{chat:{id:chat,type:'private'},text}})});
test('Persistent sessions, duplicate updates and delivery retries',async()=>{
 const {webhook}=await import('./worker.mjs');
 const sent=[],transport=async(u,o)=>{sent.push(JSON.parse(o.body));return Response.json({ok:true})};
 assert.equal((await webhook(req(1,'Rent in October'),env,transport)).status,200);
 assert.ok(sent[0].text.includes('Rent · Withdrawals'));
 sent.length=0;
 await webhook(req(1,'Rent in October'),env,transport);assert.equal(sent.length,0);
 await webhook(req(2,'And November?'),env,transport);assert.ok(sent[0].text.includes('Rent · Withdrawals'));
 sent.length=0;
 await webhook(req(3,'And November?',2),env,transport);assert.ok(sent[0].text.includes('identify'));
 assert.equal((await webhook(req(4,'test',1,'bad'),env,transport)).status,401);
 assert.equal((await webhook(req(5,'Zomato October payouts'),env,async()=>new Response('',{status:429}))).status,503);
 sent.length=0;
 assert.equal((await webhook(req(5,'Zomato October payouts'),env,transport)).status,200);
 assert.ok(sent[0].text.includes('23,00,066.65'));
 sent.length=0;
 await webhook(req(6,'/reset'),env,transport);
 await webhook(req(7,'And October?'),env,transport);
 assert.ok(sent.at(-1).text.includes('identify'));
});
