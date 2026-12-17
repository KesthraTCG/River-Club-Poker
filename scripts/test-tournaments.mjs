import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { generateKeyPairSync, sign } from 'node:crypto';
import worker from '../worker/index.js';
import { verifyFirebaseToken } from '../firebase-auth.mjs';

const db = new DatabaseSync(':memory:');
db.exec(readFileSync(new URL('../drizzle/0000_rooms.sql', import.meta.url), 'utf8'));
db.exec(readFileSync(new URL('../drizzle/0001_tournaments.sql', import.meta.url), 'utf8'));
const DB = {prepare(query){return {bind(...args){return {
  async first(){return db.prepare(query).get(...args)},
  async all(){return {results:db.prepare(query).all(...args)}},
  async run(){return {meta:{changes:Number(db.prepare(query).run(...args).changes)}}}
}}}}};
const env={DB,firebaseConfig:{projectId:'test'},verifyUser:async token=>({uid:token})};
async function post(uid, body){
  const response=await worker.fetch(new Request('http://game/api',{method:'POST',
    headers:{'Content-Type':'application/json',...(uid?{Authorization:'Bearer '+uid}:{})},body:JSON.stringify(body)}),env);
  return {status:response.status,body:await response.json()};
}

assert.equal((await post(null,{op:'tournamentCreate'})).status,401);
let result=await post('u1',{op:'tournamentCreate',name:'Alice',tableSize:2,stack:1000,bb:20});
assert.equal(result.status,200);
const code=result.body.tournament.code;
assert.equal((await post('u1',{op:'tournamentStart',code})).status,400);
const joins=await Promise.all([['u2','Bob'],['u3','Camille'],['u4','David']].map(([uid,name])=>post(uid,{op:'tournamentJoin',code,name})));
assert(joins.every(join=>join.status===200));
result=await post('u2',{op:'tournamentJoin',code,name:'Bob'});
assert.equal(result.body.tournament.members.length,4);
assert.equal((await post('outsider',{op:'tournamentPoll',code})).status,400);
assert.equal((await post('u2',{op:'tournamentStart',code})).status,400);
result=await post('u1',{op:'tournamentStart',code});
assert.equal(result.body.tournament.tableCount,2);
assert.equal(result.body.tournament.room.players.length,2);
assert.equal('accountUid' in result.body.tournament.room.players[0],false);
assert.equal((await post('u5',{op:'tournamentJoin',code,name:'Tardif'})).status,400);
const other=await post('u2',{op:'tournamentPoll',code});
assert(other.body.tournament.room.players.filter(p=>p.id!=='me').every(p=>p.cards.every(c=>c==='?')));
assert.equal((await post('u1',{op:'tournamentAct',code,hand:999,stage:'preflop',turnAt:0,action:'call'})).status,400);

function modifyTournament(fn){
  const row=db.prepare('SELECT state FROM tournaments WHERE code=?').get(code);
  const state=JSON.parse(row.state);fn(state);
  db.prepare('UPDATE tournaments SET state=? WHERE code=?').run(JSON.stringify(state),code);
}
modifyTournament(t=>{
  for(const [i,table] of t.tables.entries()){
    table.stage='showdown';table.nextAt=0;table.turn=-1;
    table.players[0].chips=i?1500:2500;table.players[1].chips=0;
  }
});
result=await post('u1',{op:'tournamentPoll',code});
assert.equal(result.body.tournament.round,2);
assert.equal(result.body.tournament.tableCount,1);
const row=JSON.parse(db.prepare('SELECT state FROM tournaments WHERE code=?').get(code).state);
assert.equal(row.tables[0].players.reduce((sum,p)=>sum+p.chips,0)+row.tables[0].pot,4000);
const winner=row.tables[0].players[0];
modifyTournament(t=>{
  const table=t.tables[0];table.stage='showdown';table.nextAt=0;table.turn=-1;
  table.players[0].chips=4000;table.players[1].chips=0;
});
result=await post('u1',{op:'tournamentPoll',code});
assert.equal(result.body.tournament.stage,'finished');
assert.equal(result.body.tournament.winnerName,winner.name);
await post('u1',{op:'tournamentPoll',code});
const ranking=await post(null,{op:'leaderboard'});
assert.deepEqual(ranking.body.ranking,[{winner_name:winner.name,wins:1}]);

const {privateKey,publicKey}=generateKeyPairSync('rsa',{modulusLength:2048});
const originalFetch=globalThis.fetch;
globalThis.fetch=async()=>new Response(JSON.stringify({test:publicKey.export({type:'spki',format:'pem'})}),{headers:{'cache-control':'max-age=300'}});
const encode=value=>Buffer.from(JSON.stringify(value)).toString('base64url');
function idToken(payload){
  const content=encode({alg:'RS256',kid:'test'})+'.'+encode(payload);
  return content+'.'+sign('RSA-SHA256',Buffer.from(content),privateKey).toString('base64url');
}
const now=Math.floor(Date.now()/1000),claims={aud:'test',iss:'https://securetoken.google.com/test',sub:'user',iat:now,auth_time:now,exp:now+60};
assert.deepEqual(await verifyFirebaseToken(idToken(claims),'test'),{uid:'user'});
await assert.rejects(verifyFirebaseToken(idToken({...claims,aud:'other'}),'test'));
await assert.rejects(verifyFirebaseToken(idToken({...claims,exp:now-1}),'test'));
await assert.rejects(verifyFirebaseToken(idToken(claims).slice(0,-5)+'abcde','test'));
globalThis.fetch=originalFetch;
console.log('Tournois et vérification Firebase OK');
