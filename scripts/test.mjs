import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const src=readFileSync(new URL('../worker/engine.js',import.meta.url),'utf8')+'\nexport {makeRoom,hand,action,view,evaluate,five,tick};';
const {makeRoom,hand,action,view,evaluate,five}=await import('data:text/javascript;base64,'+Buffer.from(src).toString('base64'));
assert.deepEqual(five(['14s','13s','12s','11s','10s']),[8,14]);
assert.deepEqual(five(['14s','2h','3s','4c','5d']),[4,5]);
for(const variant of ['holdem','omaha','draw','short']){
for(let round=0;round<40;round++){
const {s,token}=makeRoom({variant,stack:1000,bb:20,max:6,bots:5});s.started=Date.now();s.players.forEach(p=>p.chips=1000);hand(s);
const v=view(s,token);assert.equal(v.deck,undefined);assert(v.players.filter(p=>p.id!=='me').every(p=>p.cards.every(c=>c==='?')));
let n=0;
while(s.stage!=='showdown'&&n++<100){let p=s.players[s.turn];assert(p,'missing turn '+s.stage);if(s.stage==='draw')action(s,p,'draw',[0,1,2]);else {let target=s.current+s.minRaise;let cap=s.variant==='omaha'?Math.min(p.bet+p.chips,s.current+s.pot+Math.max(0,s.current-p.bet)):p.bet+p.chips;if(n%8===0&&!p.acted&&target<=cap)action(s,p,'raise',target);else action(s,p,'call')}}
assert.equal(s.stage,'showdown',variant);assert.equal(s.players.reduce((a,p)=>a+p.chips,0),6000,variant+' chip conservation');assert(s.winners.length);
}
console.log(variant+' OK');
}
{
const {s,token}=makeRoom({name:'Humain',bots:1}),now=Date.now();
s.emotes=[{id:token,text:'👍',at:now},{id:s.players[1].id,text:'🔥',at:now},{id:token,text:'expired',at:now-3000}];
assert.deepEqual(view(s,token).emotes.map(({player,text})=>({player,text})),[{player:'me',text:'👍'},{player:'1',text:'🔥'}]);
}
{
const apiSrc=readFileSync(new URL('../worker/api.js',import.meta.url),'utf8');
const {default:worker}=await import('data:text/javascript;base64,'+Buffer.from(src.replace(/\nexport \{makeRoom,hand,action,view,evaluate,five,tick\};$/,'')+'\n'+apiSrc).toString('base64'));
let row=null;
const DB={prepare(query){return {bind(...values){return {async first(){return query.startsWith('SELECT')?row:null},async run(){if(query.startsWith('INSERT'))row={version:0,state:values[1]};else if(query.startsWith('UPDATE')&&row?.version===values[3]){row={version:row.version+1,state:values[0]};return {meta:{changes:1}}}return {meta:{changes:0}}}}}}}};
const post=async body=>worker.fetch(new Request('http://game/api',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}),{DB});
let response=await post({op:'create',name:'Hôte',bots:1,stack:1000}),data=await response.json(),session={token:data.token,code:data.room.code};
response=await post({...session,op:'start'});assert.equal((await response.json()).room.stage,'preflop');
const saved=JSON.parse(row.state);saved.stage='finished';saved.champion='Bot';row.state=JSON.stringify(saved);
response=await post({...session,op:'restart'});data=await response.json();assert.equal(response.status,200);assert.equal(data.room.stage,'preflop');assert.equal(data.room.players.reduce((sum,p)=>sum+p.chips,0),1970);
response=await post({...session,op:'emote',emote:'🔥',eventId:'event-test'});data=await response.json();assert.equal(response.status,200);assert.equal(data.room.emotes.at(-1).eventId,'event-test');assert.equal('id' in data.room.emotes.at(-1),false);
}
