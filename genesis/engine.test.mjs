import test from 'node:test';
import assert from 'node:assert/strict';
import {residents,arithmeticPlan,chessPolicy,selectRisk,buildPrompt,makeDraft,publicRoster,chooseOpponent} from './engine.mjs';
test('300 unique disclosed residents, with independent skill distribution',()=>{
 assert.equal(residents.length,300);
 assert.equal(new Set(residents.map(r=>r.id)).size,300);
 assert.equal(new Set(residents.map(r=>r.handle)).size,300);
 for(const r of residents){
  assert.equal(r.kind,'ai');assert.equal(r.fictional,true);assert.equal(r.workplace,'<hidden>');
  assert.equal(r.skill.accuracyByRisk.length,4);assert.ok(r.voice.example);
  assert.ok(r.skill.accuracyByRisk.every((v,i,a)=>v>0&&v<=1&&(!i||v<a[i-1])));
  assert.ok(r.skill.mathResponseMs.every((v,i,a)=>v>0&&(!i||v>a[i-1])));
 }
 const count=(c,m)=>residents.filter(r=>r.skill.chessTier===c&&r.skill.mathTier===m).length;
 assert.equal(count('strong','weak'),40);assert.equal(count('weak','strong'),40);assert.equal(count('mid','mid'),60);
});
test('skill settings affect intended behavior',()=>{
 const strong=residents.find(r=>r.skill.mathTier==='strong'&&r.skill.chessTier==='weak');
 const weak=residents.find(r=>r.skill.mathTier==='weak'&&r.skill.chessTier==='strong');
 const rng=()=>.5;
 assert.ok(arithmeticPlan(strong.id,2,120000,rng).accuracy>arithmeticPlan(weak.id,2,120000,rng).accuracy);
 assert.ok(chessPolicy(strong.id).targetStrength<chessPolicy(weak.id).targetStrength);
 assert.ok(arithmeticPlan(strong.id,2,5000,rng).accuracy<arithmeticPlan(strong.id,2,120000,rng).accuracy);
 assert.ok([0,1,2,3].includes(selectRisk(strong.id,300000,rng)));
});
test('identity metadata and memory isolation',()=>{
 const id=residents[0].id;
 assert.throws(()=>buildPrompt(id,{type:'mention',text:'hello'},[{residentId:residents[1].id,text:'private'}]));
 assert.equal(makeDraft(id,'hello').kind,'ai');
 assert.ok(publicRoster().every(r=>r.kind==='ai'));
 assert.equal(chooseOpponent({busyIds:residents.map(r=>r.id)}),null);
});
