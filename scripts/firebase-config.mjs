import { spawnSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';

const [projectId, appId, account] = process.argv.slice(2);
if (!projectId || !appId) {
  console.error('Usage : npm run firebase:configure -- <project-id> <app-id> [compte-google]');
  process.exit(1);
}
const args=['--yes','firebase-tools','apps:sdkconfig','WEB',appId,'--project',projectId,'--json'];
if(account)args.push('--account',account);
const result=spawnSync('npx',args,{encoding:'utf8',timeout:120000});
if(result.status!==0){
  console.error('Impossible de récupérer la configuration Firebase. Vérifiez la connexion de la CLI et les droits sur le projet.');
  process.exit(1);
}
let config;
try{config=JSON.parse(result.stdout).result.sdkConfig}catch{throw new Error('Réponse Firebase invalide.')}
for(const key of ['projectId','appId','apiKey','authDomain']){
  if(typeof config[key]!=='string'||!/^[A-Za-z0-9._:-]+$/.test(config[key]))throw new Error('Configuration Firebase invalide : '+key);
}
if(config.projectId!==projectId||config.appId!==appId)throw new Error('Le projet ou l’application Firebase ne correspond pas.');
const text=`FIREBASE_PROJECT_ID=${config.projectId}\nFIREBASE_APP_ID=${config.appId}\nFIREBASE_API_KEY=${config.apiKey}\nFIREBASE_AUTH_DOMAIN=${config.authDomain}\n`;
try{writeFileSync('.env',text,{flag:'wx',mode:0o600})}
catch(e){if(e.code==='EEXIST')throw new Error('Le fichier .env existe déjà : aucune modification effectuée.');throw e}
console.log('Configuration Firebase enregistrée dans .env.');
