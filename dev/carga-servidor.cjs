// Prueba de carga del servidor (datos temporales, puerto 4195): node dev/carga-servidor.cjs [usuarios] [segundos]
// Cada usuario virtual hace lo que hace un jugador: abre la página, pide config, carga datos, arranca y termina partida.
const path=require('path'),fs=require('fs'),os=require('os'),{spawn}=require('child_process');
const U=+process.argv[2]||300,S=+process.argv[3]||20,dir=fs.mkdtempSync(path.join(os.tmpdir(),'vsload-')),B='http://127.0.0.1:4195';
const srv=spawn(process.execPath,[path.join(__dirname,'..','server','server.cjs')],{env:{...process.env,PORT:'4195',HOST:'127.0.0.1',VS_DATA_DIR:dir,VS_TRUST_PROXY:'1',NODE_ENV:'production'},stdio:['ignore','ignore','inherit']});
const lat=[],err={};let n=0;const W=t=>new Promise(r=>setTimeout(r,t));
async function call(ip,m,u,body,h={}){const t=performance.now();try{const r=await fetch(B+u,{method:m,headers:{'x-forwarded-for':ip,'content-type':'application/json',...h},body:body?JSON.stringify(body):undefined});const j=u.startsWith('/api')?await r.json().catch(()=>({})):await r.arrayBuffer();lat.push(performance.now()-t);n++;if(r.status>=400){const k=r.status+' '+(j.error||u);err[k]=(err[k]||0)+1}return j}catch(e){err[e.code||e.message]=(err[e.code||e.message]||0)+1}}
async function user(i,end){let k=0;while(Date.now()<end){const ip='10.'+(i>>8)+'.'+(i&255)+'.'+(k++%250),email=`u${i}x${k}@prueba.test`;
await call(ip,'GET','/');await call(ip,'GET','/api/config?country=ar');const L=await call(ip,'POST','/api/lead',{name:'Prueba',email,age:25,consent:true,country:'ar'});
const tok=L&&L.leadToken;const R=await call(ip,'POST','/api/run/start',{email,country:'ar',levelId:'buenos-aires',vehicle:'skate'},{'x-vs-lead':tok||''});
await call(ip,'POST','/api/run/end',{runId:R&&R.runId,score:1500,time:90,completed:false,stats:{}},{'x-vs-lead':tok||''})}}
(async()=>{for(let i=0;i<40;i++){await W(250);try{await fetch(B+'/api/config?country=ar');break}catch(_){}}
const end=Date.now()+S*1000,t0=Date.now();await Promise.all([...Array(U)].map((_,i)=>user(i,end)));const s=(Date.now()-t0)/1000;
if(!lat.length){console.log('sin respuestas',err);srv.kill();return}lat.sort((a,b)=>a-b);const p=q=>lat[Math.floor(lat.length*q)].toFixed(0)+' ms';
console.log(`${U} usuarios a la vez, ${s.toFixed(0)} s: ${n} pedidos, ${(n/s).toFixed(0)} pedidos/s, mediana ${p(.5)}, p95 ${p(.95)}, p99 ${p(.99)}`);console.log('respuestas con error:',err);
const mem=fs.statSync(path.join(dir,'vans-spot.db')).size;console.log('base al final:',(mem/1048576).toFixed(1),'MB');srv.kill();setTimeout(()=>fs.rmSync(dir,{recursive:true,force:true}),800)})();
