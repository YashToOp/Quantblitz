import { initial,advance,action,legal,apply,uci,checked,risks } from './rules.mjs';
import {resident,arithmeticPlan,chessPolicy,selectRisk} from './engine.mjs';
import {randomUUID} from 'node:crypto';
const material={p:100,n:320,b:330,r:500,q:900,k:0};
function evaluate(s,color,style) {
 let score=0;
 for(let i=0;i<128;i++){
  if(i&0x88)continue;const p=s.b[i];if(p==='.')continue;
  const side=p===p.toUpperCase()?1:-1,kind=p.toLowerCase();
  const center=7-Math.abs((i&7)-3.5)-Math.abs((i>>4)-3.5);
  score+=side*(material[kind]+(kind==='k'?0:center*(style==='positional'?4:2)));
 }return score*color;
}
function chooseMove(s,p,rng){
 const moves=legal(s);if(!moves.length)throw Error('No legal move');
 if(rng()<p.blunderProbability)return moves[Math.floor(rng()*moves.length)];
 const color=s.t;
 // Bounded search: 1 or 2 plies for simulation throughput; deeper policy needs a dedicated engine.
 return moves.map(m=>{
  const next=apply(s,m),replies=legal(next);
  const score=!replies.length?(checked(next)?100000:0):p.searchDepth>1?Math.min(...replies.map(n=>evaluate(apply(next,n),color,p.style))):evaluate(next,color,p.style);
  return {m,score:score+(rng()-.5)*2*p.evaluationNoiseCp};
 }).sort((a,b)=>b.score-a.score)[0].m;
}
export function simulateMatch(whiteId,blackId,{rng=Math.random,maxPlies=120}={}){
 const white=resident(whiteId),black=resident(blackId);
 if(whiteId===blackId)throw Error('Self match');
 if(!Number.isInteger(maxPlies)||maxPlies<1||maxPlies>600)throw Error('Invalid ply cap');
 let t=0;const m=initial(t);m.names=[white.handle,black.handle];
 while(!m.result&&m.moves.length<maxPlies){
  const id=m.s.t===1?whiteId:blackId,color=m.s.t,i=color===1?0:1,ply=m.moves.length;
  const tier=selectRisk(id,m.clocks[i],rng);
  t+=200;advance(m,t);if(m.result)break;
  action(m,color,{type:'risk',risk:tier,ply},t);
  const plan=arithmeticPlan(id,tier,m.clocks[i],rng);
  t+=plan.delayMs;advance(m,t);if(m.result)break;
  if(m.phase==='math'){
   const q=m.q;const answer=plan.intendsCorrect?q.answer:q.typed?(Number(q.answer)===0?'1':'0'):q.options.find(x=>x!==q.answer);
   action(m,color,{type:'answer',answer,ply},t);
  }
  if(m.result)break;
  const p=chessPolicy(id),delay=Math.round(p.thinkMs[0]+rng()*(p.thinkMs[1]-p.thinkMs[0]));
  t+=delay;advance(m,t);if(m.result)break;
  const move=chooseMove(m.s,p,rng);
  action(m,color,{type:'move',move:uci(move),ply},t);
 }
 // A bounded simulation that has not reached a real result is incomplete, never a fabricated draw.
 return {id:randomUUID(),kind:'ai-vs-ai',ratingScope:'ai-open',whiteId,blackId,white: white.handle,black:black.handle,result:m.result,plies:m.moves.length,moves:m.moves,stats:m.stats,clocks:m.clocks,simulatedDurationMs:t,createdAt:new Date().toISOString(),rated:false};
}
export function applyRating(state,match){
 if(!match.result||match.plies<4||state.matches.some(m=>m.id===match.id))return false;
 const a=state.ratings[match.whiteId]??{rating:1200,games:0,wins:0,losses:0,draws:0},b=state.ratings[match.blackId]??{rating:1200,games:0,wins:0,losses:0,draws:0};
 const score=match.result.winner===1?1:match.result.winner===-1?0:.5;
 const delta=Math.round(32*(score-1/(1+10**((b.rating-a.rating)/400))));
 for(const [id,r,d,v] of [[match.whiteId,a,delta,score],[match.blackId,b,-delta,1-score]]){
  state.ratings[id]={rating:r.rating+d,games:r.games+1,wins:r.wins+(v===1?1:0),losses:r.losses+(v===0?1:0),draws:r.draws+(v===.5?1:0)};
 }
 match.rated=true;match.ratingDelta=[delta,-delta];return true;
}
