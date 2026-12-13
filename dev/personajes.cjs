// hoja de personajes de cerca: node dev/personajes.cjs salida
const { open } = require('./cdp.cjs'), fs = require('node:fs'), path = require('node:path');
(async () => { const b = await open('http://localhost:4180/', { w: 1200, h: 800 });
  const r = await b.ev(`(async()=>{ window.requestAnimationFrame=()=>0; document.getElementById('ui').style.display='none'; const W=VS_World, lv=VS_LEVELS['buenos-aires']; W.load(lv); await new Promise(r=>setTimeout(r,2500));
    const w=520,h=640; W.renderer.setPixelRatio(1); W.renderer.setSize(w,h,false); W.camera.aspect=w/h; W.camera.fov=34; W.camera.updateProjectionMatrix();
    const sky=W.scene.children.find(o=>o.material&&o.material.uniforms&&o.material.uniforms.horizon), O=VS_CONFIG.outfits;
    const set=[['skate','m',0,0.6,1],['skate','f',1,-0.6,1],['bmx','m',0,0.7,1],['skate','m',2,2.6,1],['skate','m',3,0.35,2],['skate','f',4,-0.35,2],['bmx','m',0,0.3,2],['skate','m',5,2.7,2]];
    const c=document.createElement('canvas'); c.width=w*4;c.height=h*2; const g=c.getContext('2d');
    set.forEach((q,n)=>{ const s=VS_Sim.create(lv,{vehicle:q[0]}); s.x=36;s.z=-20;s.heading=0;s.speed=0; const R=VS_Riders.create(W.scene,{vehicle:q[0],outfitId:O[n%O.length].id,character:VS_Riders.randomSkater&&q[0]=='skate'?VS_Riders.randomSkater(q[2]*37+5,{gender:q[1]}):{gender:q[1],seed:q[2]*37+5}});
      for(let i=0;i<40;i++){R.update(s,.016);} const y=q[4]==2?1.5:0.95,d=q[4]==2?1.9:4.3; W.camera.position.set(36+Math.sin(q[3])*d,(s.y||0)+y+.15,-20+Math.cos(q[3])*d); W.camera.lookAt(36,(s.y||0)+y,-20); W.setFocus(36,-20); for(let i=0;i<2;i++){W.update(.016,s);W.camera.position.set(36+Math.sin(q[3])*d,(s.y||0)+y+.15,-20+Math.cos(q[3])*d); W.camera.lookAt(36,(s.y||0)+y,-20);VS_FX.render(sky);} g.drawImage(W.renderer.domElement,(n%4)*w,(n>>2)*h,w,h); R.dispose&&R.dispose(); });
    window.__j=c.toDataURL('image/jpeg',.9); return 'ok'})()`);
  const d = await b.ev('window.__j'); fs.writeFileSync(path.join(__dirname, '_shots', (process.argv[2] || 'pers') + '.jpg'), Buffer.from(d.split(',')[1], 'base64')); console.log(r, b.errors.filter(e => !/warning/.test(e))); await b.close(); })().catch(e => { console.error(e); process.exit(1); });
