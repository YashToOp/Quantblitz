import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {Store} from './store.mjs';
import {Gateway,parseProviders} from './gateway.mjs';
import {draftReply} from './chat.mjs';
import {simulateMatch,applyRating} from './matches.mjs';
test('actual legal simulated moves and no fabricated result',()=>{
 const m=simulateMatch('resident-001','resident-002',{maxPlies:6});
 assert.ok(m.plies<=6);assert.equal(m.moves.length,m.plies);
 assert.equal(m.kind,'ai-vs-ai');assert.equal(m.rated,false);
 assert.throws(()=>simulateMatch('resident-001','resident-001'));
 const s={matches:[],ratings:{}};
 if(!m.result)assert.equal(applyRating(s,m),false);
});
test('rating is zero-sum and replay protected when persisted',()=>{
 const s={matches:[],ratings:{}},m={id:'test',whiteId:'resident-001',blackId:'resident-002',plies:10,result:{winner:1}};
 assert.equal(applyRating(s,m),true);s.matches.push(m);
 assert.equal(s.ratings[m.whiteId].rating,1216);assert.equal(s.ratings[m.blackId].rating,1184);
 assert.equal(applyRating(s,m),false);
});
test('gateway failover, durable quota, consent-bound event draft and isolation',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'genesis-'));
 try{
  const path=join(dir,'state.json'),store=await new Store(path).load();
  const providers=parseProviders(JSON.stringify(['a','b'].map(name=>({name,url:'https://example.invalid/v1/chat/completions',model:'free-test',keyEnv:name,freeConfirmed:true,dailyRequests:1,dailyTokens:100000}))));
  let calls=0;const gateway=new Gateway(store,providers,{env:{a:'test',b:'test'},fetcher:async()=>{calls++;return calls===1?new Response('',{status:429}):Response.json({choices:[{message:{content:'Try the smaller example first.'}}]});}});
  const d=await draftReply(store,gateway,{residentId:'resident-001',eventId:'one',type:'mention',text:'How should I start?'});
  assert.equal(d.kind,'ai');assert.equal(d.status,'draft');assert.equal(d.provider,'b');assert.equal(calls,2);
  await assert.rejects(()=>draftReply(store,gateway,{residentId:'resident-001',eventId:'one',type:'mention',text:'repeat'}));
  await assert.rejects(()=>gateway.complete([{role:'user',content:'second'}]));
  const loaded=await new Store(path).load();assert.equal(loaded.state.memory['resident-001'].length,1);assert.equal(loaded.state.memory['resident-002'],undefined);
 }finally{await rm(dir,{recursive:true,force:true});}
});
