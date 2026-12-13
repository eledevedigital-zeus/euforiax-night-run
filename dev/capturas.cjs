// node dev/capturas.cjs <prefijo> [ciudad,ciudad] [mobile]  -> hoja de 6 vistas por ciudad en dev/_shots/<prefijo>-<ciudad>.jpg (fuera de git)
const { open } = require('./cdp.cjs'), fs = require('node:fs'), path = require('node:path');
const pre = process.argv[2] || 'x', ids = (process.argv[3] && process.argv[3] !== 'todas' ? process.argv[3] : 'buenos-aires,rosario,cordoba,cdmx,los-angeles,montevideo').split(',');
(async () => {
  const b = await open('http://localhost:4180/', { w: 1200, h: 800, mobile: process.argv[4] === 'mobile' });
  for (const id of ids) {
    const r = await b.ev(`(async()=>{ window.requestAnimationFrame=()=>0; document.getElementById('ui').style.display='none';
      const W=VS_World, lv=VS_LEVELS['${id}']; W.load(lv); if(W.setPlayer)W.setPlayer({name:'Lucho',outfitId:'old-skool',vehicle:'skate',gender:'m',lang:'es',countryId:'ar'});
      await new Promise(r=>setTimeout(r,3000));
      const w=800,h=500; W.renderer.setPixelRatio(1); W.renderer.setSize(w,h,false); W.camera.aspect=w/h; W.camera.updateProjectionMatrix();
      const s=VS_Sim.create(lv,{vehicle:'skate'}), R=VS_Riders.create(W.scene,{vehicle:'skate',outfitId:'old-skool',character:{gender:'m',look:0}}), C=VS_Camera.create(W.camera);
      const pts=[[lv.spawn.x,lv.spawn.z,lv.spawn.heading]]; lv.pickups.slice(0,4).forEach((p,i)=>{const L=lv.landmarks[0]||{x:0,z:0}; pts.push([p.x,p.z,i%2?lv.spawn.heading+Math.PI:Math.atan2(L.x-p.x,L.z-p.z)])}); pts.push([lv.spawn.x,lv.spawn.z,lv.spawn.heading+Math.PI*.6]);
      const c=document.createElement('canvas'); c.width=w*2;c.height=h*3; const g=c.getContext('2d'), out=[];
      pts.forEach((p,n)=>{ s.x=p[0];s.z=p[1];s.heading=p[2];s.speed=6;s.y=VS_Sim.groundAt?VS_Sim.groundAt(lv,s.x,s.z)||0:0; C.reset(s); for(let i=0;i<14;i++){R.update(s,.016);C.update(s,.016);W.update(.03,s);} W.renderer.info.reset(); if(window.VS_FX&&VS_FX.render)VS_FX.render(W.scene.children.find(o=>o.material&&o.material.uniforms&&o.material.uniforms.horizon)); else W.renderer.render(W.scene,W.camera); out.push(W.renderer.info.render.calls+'/'+W.renderer.info.render.triangles); g.drawImage(W.renderer.domElement,(n%2)*w,(n>>1)*h,w,h);});
      R.dispose&&R.dispose(); window.__j=c.toDataURL('image/jpeg',.88); return out.join(' ')})()`);
    const d = await b.ev('window.__j'); fs.writeFileSync(path.join(__dirname, '_shots', pre + '-' + id + '.jpg'), Buffer.from(d.split(',')[1], 'base64'));
    console.log(id, r);
  }
  if (b.errors.length) console.log('ERRORES', [...new Set(b.errors)].slice(0, 6)); await b.close();
})().catch(e => { console.error(e); process.exit(1); });
