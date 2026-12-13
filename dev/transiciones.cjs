// mide saltos bruscos de huesos cuadro a cuadro en una secuencia de movimientos (metros por cuadro^2, en el sistema del rider)
const { open } = require('./cdp.cjs');
(async () => { const b = await open('http://localhost:4180/', { w: 800, h: 600 });
 for (const veh of ['skate', 'bmx']) console.log(veh, await b.ev(`(()=>{ window.requestAnimationFrame=()=>0; const W=VS_World, lv=VS_LEVELS['buenos-aires'], s=VS_Sim.create(lv,{vehicle:'${veh}'}), R=VS_Riders.create(W.scene,{vehicle:'${veh}',outfitId:'old-skool',character:{gender:'m',seed:3}});
  const root=R.group||R.object||R.root, T=THREE, nodes=[]; (root||W.scene).traverse(o=>{if(o!==root&&nodes.length<400&&(o.isMesh||o.isGroup||o.isBone))nodes.push(o)});
  let seed=7;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647; const prev=[],pv=[],res=[],v=new T.Vector3(),inv=new T.Matrix4(); let lastK='',inp={steer:0,drive:1},hold=0;
  for(let f=0;f<60*70;f++){ if(hold--<=0){hold=8+rnd()*40;const q=rnd();inp={steer:q<.2?1:q<.4?-1:0,drive:rnd()<.85?1:-1,jumpHeld:rnd()<.35,trick1Held:rnd()<.3,trickHeld:false,trick2Held:rnd()<.2,trick3Held:rnd()<.2};inp.trickHeld=inp.trick1Held;}
   VS_Sim.step(s,inp,1/60); if(s.done||s.timeLeft<3){s.timeLeft=90;} R.update(s,1/60); W.scene.updateMatrixWorld(true);
   const c=Math.cos(s.heading),n=Math.sin(s.heading), k=(s.grounded?'piso':'aire')+(s.bail?'+caida':'')+(s.trick?'+'+s.trick.kind:'')+(s.manual?'+manual':'')+(s.grinding?'+grind':'');
   let mx=0,who=''; nodes.forEach((o,i)=>{v.setFromMatrixPosition(o.matrixWorld);v.x-=s.x;v.y-=s.y;v.z-=s.z;const x=v.x*c-v.z*n,z=v.x*n+v.z*c,p=[x,v.y,z];if(prev[i]){const d=p.map((a,j)=>a-prev[i][j]);if(pv[i]){const a=Math.hypot(d[0]-pv[i][0],d[1]-pv[i][1],d[2]-pv[i][2]);if(a>mx){mx=a;who=o.name||o.type+i}}pv[i]=d;}prev[i]=p;});
   if(f>10)res.push([mx,(lastK+' > '+k),who]); lastK=k; }
  const g={};res.forEach(r=>{const q=g[r[1]]=g[r[1]]||{n:0,m:0,w:''};q.n++;if(r[0]>q.m){q.m=r[0];q.w=r[2]}}); R.dispose&&R.dispose();
  return nodes.length+String.fromCharCode(10)+Object.entries(g).sort((a,b)=>b[1].m-a[1].m).slice(0,16).map(e=>e[1].m.toFixed(3)+'  x'+e[1].n+'  '+e[0]+'  '+e[1].w).join(String.fromCharCode(10))})()`)); await b.close(); })().catch(e=>{console.error(e);process.exit(1)});
