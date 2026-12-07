// Explicitly provisioned free-tier endpoints only; no paid fallback or account cycling.
const DAY=()=>new Date().toISOString().slice(0,10);
export function parseProviders(raw='[]'){
 const rows=JSON.parse(raw);if(!Array.isArray(rows))throw Error('Provider configuration must be an array');
 const seen=new Set();
 return rows.map(p=>{
  const u=new URL(p.url);
  if(u.protocol!=='https:'||u.username||u.password||u.search||u.hash)throw Error('HTTPS provider URL required');
  if(!p.name||seen.has(p.name)||!p.model||!p.keyEnv||p.freeConfirmed!==true||!Number.isInteger(p.dailyRequests)||p.dailyRequests<1||!Number.isInteger(p.dailyTokens)||p.dailyTokens<1)throw Error('Invalid/free-tier unverified provider');
  seen.add(p.name);return {...p,url:u.href};
 });
}
export class Gateway {
 constructor(store,providers,{env=process.env,fetcher=fetch}={}){this.store=store;this.providers=providers;this.env=env;this.fetcher=fetcher;this.cooldown=new Map();}
 async complete(messages){
  // Reserve a conservative token budget before a request. Failed requests remain reserved.
  const reserve=Buffer.byteLength(JSON.stringify(messages),'utf8')+300;
  for(const p of this.providers){
   const key=this.env[p.keyEnv];if(!key||(this.cooldown.get(p.name)??0)>Date.now())continue;
   const accepted=await this.store.mutate(st=>{
    const k=DAY()+':'+p.name,u=st.usage[k]??{requests:0,tokens:0};
    if(u.requests>=p.dailyRequests||u.tokens+reserve>p.dailyTokens)return false;
    st.usage[k]={requests:u.requests+1,tokens:u.tokens+reserve};return true;
   });
   if(!accepted)continue;
   try{
    const response=await this.fetcher(p.url,{method:'POST',headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'},body:JSON.stringify({model:p.model,messages,max_tokens:240,temperature:.65}),signal:AbortSignal.timeout(12000)});
    if(!response.ok){this.cooldown.set(p.name,Date.now()+(response.status===429?60000:15000));continue;}
    const body=await response.json(),text=body.choices?.[0]?.message?.content;
    if(typeof text==='string'&&text.trim()&&text.length<=2000)return {text:text.trim(),provider:p.name};
   }catch{this.cooldown.set(p.name,Date.now()+30000);}
  }
  throw Error('No configured free inference capacity available');
 }
}
