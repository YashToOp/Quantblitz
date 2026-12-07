import {resident,buildPrompt,makeDraft} from './engine.mjs';
export async function draftReply(store,gateway,{residentId,eventId,type,text}){
 resident(residentId);
 if(typeof eventId!=='string'||!/^[a-zA-Z0-9_-]{1,100}$/.test(eventId)||typeof text!=='string'||text.length>2000)throw Error('Invalid event');
 if(!['mention','discussion','analysis','challenge'].includes(type))throw Error('Invalid event type');
 const key=residentId+':'+eventId;
 const accepted=await store.mutate(s=>{if(s.events[key])return false;s.events[key]={status:'pending',at:new Date().toISOString()};return true;});
 if(!accepted)throw Error('Event already handled');
 try{
  const memory=store.state.memory[residentId]??[];
  const reply=await gateway.complete(buildPrompt(residentId,{type,text},memory));
  const draft={...makeDraft(residentId,reply.text),eventId,provider:reply.provider};
  await store.mutate(s=>{
   s.drafts.push(draft);s.drafts=s.drafts.slice(-1000);
   s.events[key]={status:'draft',id:draft.id};
   // Only the resident's own generated responses persist; do not store visitor messages by default.
   s.memory[residentId]=[...(s.memory[residentId]??[]),{residentId,text:draft.text}].slice(-24);
  });return draft;
 }catch(e){await store.mutate(s=>{delete s.events[key];});throw e;}
}
