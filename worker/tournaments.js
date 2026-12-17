function tournamentCode() {
  return Array.from({length:6},()=> 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[rnd(32)]).join('');
}

function tournamentName(value) {
  const name=String(value||'').trim();
  if(!name||name.length>24)throw Error('Choisissez un pseudo de 1 à 24 caractères.');
  return name;
}

function tournamentTable(t, players, index) {
  const {s}=makeRoom({name:'Table',variant:t.variant,format:'tournament',max:t.tableSize,stack:t.stack,bb:t.bb,minutes:t.minutes,growth:t.growth});
  s.code=t.code;
  s.players=players;
  s.host='';
  s.started=t.started;
  s.hand=t.round-1;
  s.dealer=(t.round-2+players.length)%players.length;
  s.tableNumber=index+1;
  hand(s);
  return s;
}

function tournamentNextRound(t, players) {
  t.round++;
  const count=Math.ceil(players.length/t.tableSize);
  const groups=Array.from({length:count},()=>[]);
  players.forEach((p,i)=>groups[i%count].push(p));
  t.tables=groups.map((group,i)=>tournamentTable(t,group,i));
}

function tournamentTick(t) {
  if(t.stage!=='running')return false;
  let changed=false;
  for(const table of t.tables)if(table.stage!=='showdown'&&tick(table))changed=true;
  if(!t.tables.every(table=>table.stage==='showdown'&&Date.now()>=table.nextAt))return changed;
  const players=t.tables.flatMap(table=>table.players);
  for(const p of players){
    const member=t.members.find(m=>m.uid===p.accountUid);
    member.chips=p.chips;
    if(!p.chips&&member.eliminatedRound===null)member.eliminatedRound=t.round;
  }
  const survivors=players.filter(p=>p.chips>0);
  if(survivors.length===1){
    t.stage='finished';
    t.winnerUid=survivors[0].accountUid;
    t.winnerName=survivors[0].name;
    t.tables=[];
  }else if(survivors.length>1)tournamentNextRound(t,survivors);
  else throw Error('Aucun gagnant : état du tournoi invalide.');
  return true;
}

function tournamentView(t,uid) {
  const member=t.members.find(m=>m.uid===uid);
  if(!member)throw Error('Vous ne participez pas à ce tournoi.');
  const table=t.tables.find(s=>s.players.some(p=>p.accountUid===uid));
  let room=null;
  if(table){
    const player=table.players.find(p=>p.accountUid===uid);
    room=view(table,player.id);
    room.players=room.players.map(({accountUid,...p})=>p);
  }
  return {
    code:t.code,stage:t.stage,host:t.hostUid===uid,variant:t.variant,tableSize:t.tableSize,
    stack:t.stack,bb:t.bb,minutes:t.minutes,growth:t.growth,round:t.round,
    winnerName:t.winnerName||null,eliminated:member.eliminatedRound!==null,
    members:t.members.map(m=>({name:m.name,chips:m.chips,eliminated:m.eliminatedRound!==null,me:m.uid===uid})),
    tableNumber:table?.tableNumber||null,tableCount:t.tables.length,room
  };
}

async function tournamentApi(b,db,user) {
  if(b.op==='tournamentCreate'){
    const name=tournamentName(b.name);
    const variant=Object.hasOwn(MODES,b.variant)?b.variant:'holdem';
    const tableSize=int(b.tableSize,6,2,variant==='draw'?6:8);
    const stack=int(b.stack,1000,100,1000000);
    const t={code:tournamentCode(),hostUid:user.uid,stage:'lobby',variant,tableSize,stack,
      bb:int(b.bb,20,2,Math.floor(stack/2)),minutes:int(b.minutes,7,1,60),growth:int(b.growth,200,100,300),
      round:0,started:null,tables:[],members:[{uid:user.uid,name,chips:stack,eliminatedRound:null}]};
    await db.prepare('INSERT INTO tournaments(code,version,state,updated) VALUES(?,0,?,?)').bind(t.code,JSON.stringify(t),Date.now()).run();
    return json({tournament:tournamentView(t,user.uid)});
  }
  const code=String(b.code||'').trim().toUpperCase();
  if(!/^[A-Z2-9]{6}$/.test(code))throw Error('Code de tournoi invalide.');
  for(let attempt=0;attempt<5;attempt++){
    const row=await db.prepare('SELECT version,state FROM tournaments WHERE code=?').bind(code).first();
    if(!row)throw Error('Tournoi introuvable.');
    const t=JSON.parse(row.state);
    let member=t.members.find(m=>m.uid===user.uid),changed=false;
    if(b.op==='tournamentJoin'){
      if(!member){
        if(t.stage!=='lobby')throw Error('Les inscriptions sont closes.');
        if(t.members.length>=128)throw Error('Tournoi complet.');
        member={uid:user.uid,name:tournamentName(b.name),chips:t.stack,eliminatedRound:null};
        t.members.push(member);changed=true;
      }
    }else if(!member)throw Error('Vous ne participez pas à ce tournoi.');
    if(b.op==='tournamentStart'){
      if(t.hostUid!==user.uid||t.stage!=='lobby')throw Error('Action réservée à l’hôte.');
      if(t.members.length<=t.tableSize)throw Error('Il faut plus de participants que de places par table.');
      t.started=Date.now();t.stage='running';
      tournamentNextRound(t,t.members.map(m=>({...person(m.name),accountUid:m.uid,chips:t.stack})));
      changed=true;
    }else if(b.op==='tournamentAct'){
      if(t.stage!=='running')throw Error('Le tournoi n’est pas en cours.');
      const table=t.tables.find(s=>s.players.some(p=>p.accountUid===user.uid));
      if(!table)throw Error('Vous êtes éliminé de ce tournoi.');
      if(b.hand!==table.hand||b.turnAt!==table.turnAt||b.stage!==table.stage)throw Error('Le tour a changé.');
      action(table,table.players.find(p=>p.accountUid===user.uid),b.action,b.value);
      changed=true;
    }else if(!['tournamentCreate','tournamentJoin','tournamentPoll','tournamentStart'].includes(b.op))throw Error('Action inconnue.');
    if(tournamentTick(t))changed=true;
    if(changed){
      const result=await db.prepare('UPDATE tournaments SET state=?,version=version+1,updated=?,winner_uid=?,winner_name=? WHERE code=? AND version=?')
        .bind(JSON.stringify(t),Date.now(),t.winnerUid||null,t.winnerName||null,code,row.version).run();
      if(!result.meta.changes)continue;
    }
    return json({tournament:tournamentView(t,user.uid)});
  }
  return json({error:'Conflit temporaire, réessayez.'},409);
}
