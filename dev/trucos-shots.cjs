// node dev/trucos-shots.cjs <prefijo> [ciudad] [skate|bmx] [mobile]  -> dev/_shots/<prefijo>-rampa-<ciudad>.jpg y <prefijo>-grind-<ciudad>.jpg
// Corre la simulación de verdad (subir a una rampa, chocarla de costado, saltar a una baranda y a un banco) y saca fotos de costado y con la cámara del juego.
const { open } = require('./cdp.cjs'), fs = require('node:fs'), path = require('node:path');
const pre = process.argv[2] || 'x', id = process.argv[3] || 'buenos-aires', veh = process.argv[4] === 'bmx' ? 'bmx' : 'skate', mobile = process.argv[5] === 'mobile';
(async () => {
  const b = await open('http://localhost:4180/' + (mobile ? '' : ''), { w: 1200, h: 800, mobile });
  const r = await b.ev(`(async()=>{ window.requestAnimationFrame=()=>0; document.getElementById('ui').style.display='none';
    const W=VS_World, lv=VS_LEVELS['${id}']; W.load(lv); if(W.setPlayer)W.setPlayer({name:'Lucho',outfitId:'old-skool',vehicle:'${veh}',gender:'m',lang:'es',countryId:'ar'});
    await new Promise(r=>setTimeout(r,3000));
    const w=640,h=400; W.renderer.setPixelRatio(1); W.renderer.setSize(w,h,false); W.camera.aspect=w/h; W.camera.updateProjectionMatrix();
    const R=VS_Riders.create(W.scene,{vehicle:'${veh}',outfitId:'old-skool',character:{gender:'m',look:0}}), C=VS_Camera.create(W.camera);
    const sky=W.scene.children.find(o=>o.material&&o.material.uniforms&&o.material.uniforms.horizon);
    const draw=()=>{ if(window.VS_FX&&VS_FX.render)VS_FX.render(sky); else W.renderer.render(W.scene,W.camera); };
    const fs=lv.features, ramp=fs.find(f=>f.type==='ramp'&&f.h<1.6)||fs.find(f=>f.type==='ramp'), rail=fs.find(f=>f.type==='rail'&&!/mb|est-/.test(f.id))||fs.find(f=>f.type==='rail'), ledge=fs.find(f=>f.type==='ledge'&&/banco/.test(f.id))||fs.find(f=>f.type==='ledge');
    const log=[];
    // corre un escenario: devuelve canvas con la foto tomada cuando when(s) es verdadero
    function run(o){ const s=VS_Sim.create(lv,{vehicle:'${veh}'}); s.x=o.x; s.z=o.z; s.dir=s.heading=o.h; s.speed=o.sp; s.y=s._gy=VS_Ground.height(lv,s.x,s.z); R.reset&&R.reset(); C.reset(s);
      let hit=0, ev=[];
      for(let i=0;i<(o.max||400);i++){ VS_Sim.step(s,o.input(s,i)||{},1/60); s.events.forEach(e=>ev.push(e.type+(e.name?':'+e.name:'')+(e.ok===false?'!':''))); R.update(s,1/60); C.update(s,1/60); W.update(1/60,s); if(o.when(s,i)){hit=1;break;} }
      if(o.side){ const d=o.side, cx=Math.cos(s.heading), cz=-Math.sin(s.heading); W.camera.position.set(s.x+cx*d[0]-Math.sin(s.heading)*d[2], s.y+d[1], s.z+cz*d[0]-Math.cos(s.heading)*d[2]); W.camera.lookAt(s.x,s.y+0.5,s.z); W.camera.updateMatrixWorld(); }
      draw(); log.push(o.name+(hit?'':' (NO LLEGÓ)')+' y='+s.y.toFixed(2)+' grind='+(s.grind?s.grind.name:'-')+' ev='+[...new Set(ev)].join(','));
      const c=document.createElement('canvas'); c.width=w;c.height=h; const g=c.getContext('2d'); g.drawImage(W.renderer.domElement,0,0,w,h); g.fillStyle='#000a'; g.fillRect(0,0,w,22); g.fillStyle='#fff'; g.font='14px sans-serif'; g.fillText(o.name,8,16); return c; }
    function sheet(list){ const c=document.createElement('canvas'); c.width=w*3;c.height=h*Math.ceil(list.length/3); const g=c.getContext('2d'); list.forEach((o,n)=>g.drawImage(run(o),(n%3)*w,Math.floor(n/3)*h)); return c.toDataURL('image/jpeg',.9); }
    const out={};
    if(ramp){ const rr=ramp.rot||0, fx=Math.sin(rr), fz=Math.cos(rr), lx=fz, lz=-fx, hl=ramp.len/2, u=(s)=>(s.x-ramp.x)*fx+(s.z-ramp.z)*fz, at=(d,v)=>({x:ramp.x+fx*d+lx*(v||0), z:ramp.z+fz*d+lz*(v||0)});
      const go=()=>({drive:1});
      out.rampa=sheet([
        {name:'1 entrando a la rampa (costado)', ...at(-hl-6), h:rr, sp:7, input:go, when:s=>u(s)>-hl-0.1, side:[4,0.9,0]},
        {name:'2 mitad de la rampa (costado)', ...at(-hl-6), h:rr, sp:7, input:go, when:s=>u(s)>0, side:[4,0.9,0]},
        {name:'3 llegando al labio (costado)', ...at(-hl-6), h:rr, sp:7, input:go, when:s=>u(s)>hl-0.35, side:[4,0.9,0]},
        {name:'4 mitad de la rampa (camara del juego)', ...at(-hl-6), h:rr, sp:7, input:go, when:s=>u(s)>0},
        {name:'5 choque de costado', ...at(0,-ramp.w/2-5), h:rr+Math.PI/2*(lx*Math.sin(rr+Math.PI/2)+lz*Math.cos(rr+Math.PI/2)>0?1:-1), sp:6, input:go, when:(s,i)=>i>70, side:[0.01,2.2,-5]},
        {name:'6 choque de frente por atras', ...at(hl+5), h:rr+Math.PI, sp:6, input:go, when:(s,i)=>i>70, side:[4,1.4,0]},
      ]); }
    function grindSet(f,tag,hold){ const dx=f.x2-f.x1, dz=f.z2-f.z1, L=Math.hypot(dx,dz), ux=dx/L, uz=dz/L, hd=Math.atan2(ux,uz), nx=uz, nz=-ux;
      const st=(off)=>({x:f.x1-ux*7+nx*off, z:f.z1-uz*7+nz*off}), sa=(s)=>(s.x-f.x1)*ux+(s.z-f.z1)*uz;
      const inp=(k)=>(s,i)=>({drive:1, jumpHeld: sa(s)>-2.6&&sa(s)<-2.2, trick1Held: k&&sa(s)>-2});
      return [
        {name:tag+': saltando cerca, a tiro', ...st(0.9), h:hd, sp:7, input:inp(hold), when:s=>sa(s)>-1.2, side:[3.5,0.9,-2]},
        {name:tag+': grind '+(hold?'con boton':'SIN boton')+' (costado)', ...st(0.9), h:hd, sp:7, input:inp(hold), when:s=>sa(s)>4, side:[3.5,0.9,0]},
        {name:tag+': grind (camara del juego)', ...st(0.9), h:hd, sp:7, input:inp(hold), when:s=>sa(s)>5},
      ]; }
    out.grind=sheet([...(rail?grindSet(rail,'baranda',false):[]), ...(ledge?grindSet(ledge,'banco',true):[])]);
    R.dispose&&R.dispose(); window.__o=out; return log.join('\\n')})()`);
  console.log(r);
  for (const k of ['rampa', 'grind']) { const d = await b.ev(`window.__o.${k}||''`); if (d) fs.writeFileSync(path.join(__dirname, '_shots', `${pre}-${k}-${id}${veh === 'bmx' ? '-bmx' : ''}.jpg`), Buffer.from(d.split(',')[1], 'base64')); }
  if (b.errors.length) console.log('ERRORES', [...new Set(b.errors)].slice(0, 8)); await b.close();
})().catch(e => { console.error(e); process.exit(1); });
