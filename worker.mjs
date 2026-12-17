// Telegram webhook patterns follow core.telegram.org/bots/api and grammY's hosting guide.
const welcome=['October Zomato payouts vs sales','Which vendors are overdue?','Best outlet last month'];
export function responseFor(message,state={}){
  if(message?.chat?.type!=='private'||message.from?.is_bot)return null;
  const q=message.text?.trim().slice(0,600);
  if(!q||/^\/(start|help|reset)(?:\s|$)/.test(q))return {state:{},texts:[q?'Tallyleaf is ready. Ask about September–November 2026 sales, payouts and bills. /reset clears context.':'Please type your question. Voice notes are not supported yet.'],buttons:welcome};
  const a=Tallyleaf.answer(q,state);
  if(a.error)return {state,texts:[a.error],buttons:welcome};
  const lines=[a.scope,a.title+'  '+a.amount,a.lead,...a.facts.map(x=>x.join('  ')),...a.note];
  for(const b of a.blocks)lines.push('\n'+b.title,b.headers.join(' / '),...b.rows.map(r=>r.join(' · ')));
  lines.push('\nSources',...a.sources.map(s=>s.name+' '+s.columns+' ('+s.rows.length+' rows)'));
  const texts=[''];
  for(const line of lines){if(texts.at(-1).length+line.length>3800)texts.push('');texts[texts.length-1]+=line+'\n'}
  return {state:a.state,texts,buttons:a.suggestions};
}
export async function webhook(request,env,transport=fetch){
  if(!env.TELEGRAM_WEBHOOK_SECRET || request.headers.get('X-Telegram-Bot-Api-Secret-Token')!==env.TELEGRAM_WEBHOOK_SECRET)return new Response('Unauthorized',{status:401});
  if(!env.DB||!env.TELEGRAM_BOT_TOKEN)return new Response('Not configured',{status:503});
  if(Number(request.headers.get('content-length'))>65536)return new Response('Too large',{status:413});
  let u;try{u=await request.json()}catch{return new Response('Invalid JSON',{status:400})}
  if(!Number.isSafeInteger(u.update_id))return new Response('Invalid update',{status:400});
  const msg=u.message;
  if(msg?.chat?.type!=='private'||msg.from?.is_bot)return new Response('OK');
  const id=String(msg.chat.id),now=Date.now();
  // max_connections=1 serializes webhook deliveries. Persist output before sending.
  let job=await env.DB.prepare('SELECT * FROM telegram_updates WHERE update_id=?').bind(u.update_id).first();
  if(job?.status==='done')return new Response('OK');
  if(!job){
    const session=await env.DB.prepare('SELECT * FROM telegram_sessions WHERE chat_id=?').bind(id).first();
    const previous=session&&now-session.updated_at<1800000?JSON.parse(session.state):{};
    const payload=responseFor(msg,previous);
    await env.DB.prepare('INSERT OR IGNORE INTO telegram_updates(update_id,chat_id,payload,updated_at) VALUES (?,?,?,?)').bind(u.update_id,id,JSON.stringify(payload),now).run();
    job=await env.DB.prepare('SELECT * FROM telegram_updates WHERE update_id=?').bind(u.update_id).first();
  }
  const result=JSON.parse(job.payload);
  for(let i=job.next_chunk;i<result.texts.length;i++){
    const r=await transport('https://api.telegram.org/bot'+env.TELEGRAM_BOT_TOKEN+'/sendMessage',{
      method:'POST',headers:{'content-type':'application/json'},
      body:JSON.stringify({chat_id:id,text:result.texts[i],reply_markup:{keyboard:result.buttons.map(text=>[{text}]),resize_keyboard:true}}),
      signal:AbortSignal.timeout(12000)});
    if(!r.ok || !(await r.json()).ok)return new Response('Delivery pending',{status:503});
    await env.DB.prepare('UPDATE telegram_updates SET next_chunk=?,updated_at=? WHERE update_id=?').bind(i+1,now,u.update_id).run();
  }
  await env.DB.batch([
    env.DB.prepare('INSERT INTO telegram_sessions(chat_id,state,updated_at) VALUES (?,?,?) ON CONFLICT(chat_id) DO UPDATE SET state=excluded.state,updated_at=excluded.updated_at').bind(id,JSON.stringify(result.state),now),
    env.DB.prepare("UPDATE telegram_updates SET status='done',updated_at=? WHERE update_id=?").bind(now,u.update_id),
    env.DB.prepare("DELETE FROM telegram_updates WHERE status='done' AND updated_at<?").bind(now-7*86400000),
    env.DB.prepare('DELETE FROM telegram_sessions WHERE updated_at<?').bind(now-86400000)
  ]);
  return new Response('OK');
}
export default {
  async fetch(request,env){
    const url=new URL(request.url);
    if(url.pathname==='/telegram'){
      if(request.method!=='POST')return new Response('Method not allowed',{status:405});
      try{return await webhook(request,env)}catch{return new Response('Please retry',{status:503})}
    }
    if(url.pathname==='/health')return Response.json({ok:true,version:'2026-12-17',telegram:!!(env.DB&&env.TELEGRAM_BOT_TOKEN&&env.TELEGRAM_WEBHOOK_SECRET)});
    if(!['GET','HEAD'].includes(request.method))return new Response('Method not allowed',{status:405});
    const p=url.pathname==='/'?'/index.html':url.pathname,body=assets[p];
    if(body===undefined)return new Response('Not found',{status:404});
    const type=p.endsWith('.js')?'application/javascript':p.endsWith('.css')?'text/css':p.endsWith('.svg')?'image/svg+xml':'text/html';
    return new Response(request.method==='HEAD'?null:body,{headers:{'content-type':type+'; charset=utf-8','cache-control':'no-cache','x-content-type-options':'nosniff'}});
  }
};
