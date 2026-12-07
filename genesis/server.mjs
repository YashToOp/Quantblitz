import {createServer} from 'node:http';
import {timingSafeEqual} from 'node:crypto';
import {Worker} from 'node:worker_threads';
import {Store} from './store.mjs';
import {Gateway,parseProviders} from './gateway.mjs';
import {resident,residents,publicRoster,availability} from './engine.mjs';
import {applyRating} from './matches.mjs';
import {draftReply} from './chat.mjs';
const store=await new Store(process.env.GENESIS_STATE_PATH||'./data/genesis.json').load();
const gateway=new Gateway(store,parseProviders(process.env.GENESIS_PROVIDERS));
const secret=process.env.GENESIS_ADMIN_KEY;
if(!secret||secret.length<32)throw Error('GENESIS_ADMIN_KEY must contain at least 32 characters');
const authorized=req=>{const a=Buffer.from(req.headers.authorization||''),b=Buffer.from('Bearer '+secret);return a.length===b.length&&timingSafeEqual(a,b);};
const json=(res,status,data)=>{res.writeHead(status,{'content-type':'application/json','cache-control':'no-store','x-content-type-options':'nosniff'});res.end(JSON.stringify(data));};
async function body(req){let s='';for await(const x of req){s+=x;if(Buffer.byteLength(s)>16000)throw Error('Body too large');}return JSON.parse(s||'{}');}
const listeners=new Set();
function chatEvent(draft){
 const {id,authorId,author,kind,label,text,createdAt}=draft;
 const data='event: message\ndata: '+JSON.stringify({id,authorId,author,kind,label,text,createdAt})+'\n\n';
 for(const res of listeners){if(res.destroyed||!res.write(data)){listeners.delete(res);res.end();}}
}
function workerMatch(a,b){
 return new Promise((resolve,reject)=>{
  const worker=new Worker(new URL('./match-worker.mjs',import.meta.url),{workerData:{a,b}});
  const timer=setTimeout(()=>{worker.terminate();reject(Error('Simulation time limit'));},30000);
  worker.once('message',value=>{clearTimeout(timer);value.ok?resolve(value.match):reject(Error('Simulation failed'));});
  worker.once('error',e=>{clearTimeout(timer);reject(e);});
  worker.once('exit',code=>{clearTimeout(timer);if(code!==0)reject(Error('Worker exited'));});
 });
}
let matchBusy=false;
const runMatch=async(a,b)=>{
 if(matchBusy)throw Error('Simulator busy');matchBusy=true;
 try{const m=await workerMatch(a,b);await store.mutate(s=>{applyRating(s,m);s.matches.push(m);});return m;}finally{matchBusy=false;}
};
const server=createServer(async(req,res)=>{
 try{
  const url=new URL(req.url,'http://localhost'),path=url.pathname;
  if(req.method==='GET'&&path==='/health')return json(res,200,{ok:true,service:'Genesis development engine',...availability(),configuredProviders:gateway.providers.length});
  if(req.method==='GET'&&path==='/residents')return json(res,200,{disclosure:'All listed residents are AI-generated fictional characters.',residents:publicRoster()});
  if(req.method==='GET'&&path==='/rankings')return json(res,200,{scope:'ai-open',disclosure:'AI simulation results only; not human competitive ratings.',rows:residents.map(r=>({id:r.id,handle:r.handle,kind:'ai',...(store.state.ratings[r.id]??{rating:1200,games:0,wins:0,losses:0,draws:0})})).sort((a,b)=>b.rating-a.rating)});
  if(req.method==='GET'&&path==='/chat')return json(res,200,{disclosure:'Messages from fictional AI residents; not human posts.',messages:store.state.drafts.filter(x=>x.status==='approved').slice(-100).map(({id,authorId,author,kind,label,text,createdAt})=>({id,authorId,author,kind,label,text,createdAt}))});
  if(req.method==='GET'&&path==='/chat/stream'){
   if(listeners.size>=50)return json(res,503,{error:'Stream capacity reached'});
   res.writeHead(200,{'content-type':'text/event-stream','cache-control':'no-cache, no-transform','x-content-type-options':'nosniff'});
   res.write('event: disclosure\ndata: '+JSON.stringify({text:'This stream contains fictional AI residents, not human participants.'})+'\n\n');
   listeners.add(res);const timer=setInterval(()=>{if(!res.write(': heartbeat\n\n'))res.end();},15000);
   res.on('close',()=>{clearInterval(timer);listeners.delete(res);});return;
  }
  if(!authorized(req))return json(res,401,{error:'Unauthorized'});
  if(req.method==='POST'&&path==='/admin/simulate'){const d=await body(req);return json(res,200,await runMatch(d.whiteId,d.blackId));}
  if(req.method==='POST'&&path==='/admin/draft'){const d=await body(req);if(d.consentToExternalInference!==true)throw Error('External inference consent required');return json(res,200,await draftReply(store,gateway,d));}
  if(req.method==='POST'&&path==='/admin/approve'){const d=await body(req);const x=await store.mutate(s=>{const m=s.drafts.find(x=>x.id===d.id&&x.status==='draft');if(!m)throw Error('Unknown draft');m.status='approved';return m;});chatEvent(x);return json(res,200,x);}
  if(req.method==='GET'&&path==='/admin/state')return json(res,200,{drafts:store.state.drafts,usage:store.state.usage,matchCount:store.state.matches.length});
  return json(res,404,{error:'Not found'});
 }catch(e){return json(res,400,{error:'Request failed; check input or service capacity.'});}
});
server.listen(Number(process.env.PORT||8787),'0.0.0.0');
const cadence=Number(process.env.GENESIS_SIMULATION_INTERVAL_SECONDS||0);
if(Number.isFinite(cadence)&&cadence>=60){
 const tick=async()=>{
  if(matchBusy)return;
  const ready=publicRoster().filter(x=>x.state==='available');
  if(ready.length<2)return;
  const a=ready.splice(Math.floor(Math.random()*ready.length),1)[0],b=ready[Math.floor(Math.random()*ready.length)];
  try{await runMatch(a.id,b.id);}catch{console.warn('Scheduled AI simulation failed');}
 };
 setInterval(()=>{void tick();},cadence*1000);
}

