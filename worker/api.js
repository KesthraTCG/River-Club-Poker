const json=(v,status=200)=>new Response(JSON.stringify(v),{status,headers:{'Content-Type':'application/json','Cache-Control':'no-store'}});
async function api(req,env){
if(req.method!=='POST')return json({error:'Méthode invalide'},405);
let b;try{b=await req.json()}catch{return json({error:'Requête invalide'},400)}
const db=env.DB;if(!db)return json({error:'Base de données indisponible.'},503);
try{
if(b.op==='leaderboard'){const rows=await db.prepare('SELECT winner_name, COUNT(*) AS wins FROM tournaments WHERE winner_uid IS NOT NULL GROUP BY winner_uid ORDER BY wins DESC, winner_name ASC LIMIT 50').bind().all();return json({ranking:rows.results})}
if(typeof b.op==='string'&&b.op.startsWith('tournament')){
if(!env.firebaseConfig||!env.verifyUser)return json({error:'Authentification Firebase non configurée.'},503);
const authorization=req.headers.get('Authorization')||'';
if(!authorization.startsWith('Bearer '))return json({error:'Connectez-vous pour participer.'},401);
let user;try{user=await env.verifyUser(authorization.slice(7))}catch(e){console.error('Vérification Firebase:',e.message);return json({error:'Session Firebase invalide ou indisponible.'},401)}
return await tournamentApi(b,db,user)
}
if(b.op==='create'){const {s,token}=makeRoom(b);await db.prepare('INSERT INTO rooms(code,version,state,updated) VALUES(?,0,?,?)').bind(s.code,JSON.stringify(s),Date.now()).run();return json({token,room:view(s,token)})}
const code=String(b.code||'').trim().toUpperCase();if(!/^[A-Z2-9]{6}$/.test(code))throw Error('Code de salon invalide.');
for(let attempt=0;attempt<5;attempt++){
const row=await db.prepare('SELECT version,state FROM rooms WHERE code=?').bind(code).first();if(!row)throw Error('Salon introuvable.');
const s=JSON.parse(row.state);let token=String(b.token||''),changed=false;
if(b.op==='join'){if(s.stage!=='lobby')throw Error('La partie a déjà commencé.');if(s.players.length>=s.max)throw Error('Salon complet.');const p=person(b.name);s.players.push(p);note(s,p.name+' rejoint le salon');token=p.id;changed=true}
else{const p=s.players.find(p=>p.id===token&&!p.bot);if(!p)throw Error('Session invalide.');if(b.op==='poll')changed=tick(s);
else if(b.op==='start'){if(s.host!==token||s.stage!=='lobby')throw Error('Action réservée à l’hôte.');if(s.players.length<2)throw Error('Il faut au moins deux joueurs.');s.started=Date.now();s.players.forEach(p=>p.chips=s.stack);hand(s);changed=true}
else if(b.op==='restart'){if(s.host!==token||s.stage!=='finished')throw Error('Seul l’hôte peut recommencer une partie terminée.');s.started=Date.now();s.emotes=[];s.players.forEach(p=>p.chips=s.stack);note(s,'Nouvelle partie lancée');hand(s);changed=true}
else if(b.op==='bot'){if(s.host!==token||s.stage!=='lobby'||s.players.length>=s.max)throw Error('Impossible d’ajouter un bot.');s.players.push(person('Bot '+s.players.length,true));changed=true}
else if(b.op==='act'){if(b.hand!==s.hand||b.turnAt!==s.turnAt||b.stage!==s.stage)throw Error('Le tour a changé.');action(s,p,b.action,b.value);changed=true}
else if(b.op==='emote'){const allowed=['👍','😂','😮','😎','🔥','👏'];if(!allowed.includes(b.emote))throw Error('Réaction indisponible.');const now=Date.now();s.emotes=(s.emotes||[]).filter(e=>now-e.at<2600).slice(-7);s.emotes.push({id:p.id,eventId:/^[\w-]{1,64}$/.test(String(b.eventId||''))?String(b.eventId):crypto.randomUUID(),text:b.emote,at:now});changed=true}
else if(b.op==='blinds'){if(s.host!==token||s.stage==='finished')throw Error('Action réservée à l’hôte.');s.bb=int(b.bb,s.bb,2,1000000);s.minutes=int(b.minutes,s.minutes,1,60);if(s.stage!=='lobby')s.started=Date.now()-(s.level-1)*s.minutes*60000;note(s,'Structure des blindes modifiée, applicable à la prochaine main');changed=true}
else throw Error('Action inconnue.')}
if(changed){const res=await db.prepare('UPDATE rooms SET state=?,version=version+1,updated=? WHERE code=? AND version=?').bind(JSON.stringify(s),Date.now(),code,row.version).run();if(!res.meta.changes)continue}
return json({token,room:view(s,token)})
}return json({error:'Conflit temporaire, réessayez.'},409)
}catch(e){return json({error:e.message},400)}
}
export default {async fetch(req,env){const path=new URL(req.url).pathname;if(path==='/api')return api(req,env);if(path==='/firebase-config')return json({config:env.firebaseConfig||null});if(path==='/')return new Response(PAGE,{headers:{'Content-Type':'text/html;charset=utf-8','Cache-Control':'no-store'}});return new Response('Not found',{status:404})}};
