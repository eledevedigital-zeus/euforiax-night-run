// node dev/locales.cjs <prefijo> [ciudad,ciudad] [mobile]  -> primeros planos de los locales Vans (frente, vidriera, 3/4, entrada) en dev/_shots/<prefijo>-local-<ciudad>.jpg
const { open } = require('./cdp.cjs'), fs = require('node:fs'), path = require('node:path');
const pre = process.argv[2] || 'x', ids = (process.argv[3] && process.argv[3] !== 'todas' ? process.argv[3] : 'buenos-aires,montevideo,cdmx,los-angeles,rosario,cordoba').split(',');
(async () => {
  const b = await open('http://localhost:4180/', { w: 1200, h: 800, mobile: process.argv[4] === 'mobile' });
  for (const id of ids) {
    const r = await b.ev(`(async()=>{ window.requestAnimationFrame=()=>0; document.getElementById('ui').style.display='none';
      const W=VS_World, lv=VS_LEVELS['${id}']; W.load(lv); if(W.setPlayer)W.setPlayer({name:'Lucho',outfitId:'old-skool',vehicle:'skate',gender:'m',lang:'es',countryId:'ar'});
      await new Promise(r=>setTimeout(r,3000));
      const w=900,h=600; W.renderer.setPixelRatio(1); W.renderer.setSize(w,h,false); W.camera.aspect=w/h; W.camera.updateProjectionMatrix();
      const s=VS_Sim.create(lv,{vehicle:'skate'});
      const L=(W.vansStores||[]).slice().sort((a,b)=>(b.flagship-a.flagship)||(Math.hypot(a.x-lv.spawn.x,a.z-lv.spawn.z)-Math.hypot(b.x-lv.spawn.x,b.z-lv.spawn.z)));
      if(!L.length) return 'sin locales Vans';
      const st=L[0], st2=L.find(o=>!o.flagship)||st, tx=-st.nz, tz=st.nx, views=[];
      const V=(o,d,side,y,ly,ls)=>views.push([o.x+o.nx*d+(-o.nz)*side, y, o.z+o.nz*d+o.nx*side, o.x+(-o.nz)*(ls||0), ly, o.z+o.nx*(ls||0)]);
      V(st,11,0,2.6,2.6); V(st,4.2,-st.L*0.18,1.7,1.6,-st.L*0.18); V(st,8,st.L*0.9,2.2,2.2); V(st,4.5,st.L*0.3,1.7,1.7,st.L*0.3); V(st2,10,-st2.L*0.8,2.4,2.4); V(st,8,-(st.L/2+7),2.4,2.2,-(st.L/2+7));
      const c=document.createElement('canvas'); c.width=w*2;c.height=h*3; const g=c.getContext('2d'), out=[];
      views.forEach((p,n)=>{ W.camera.position.set(p[0],p[1],p[2]); W.camera.lookAt(p[3],p[4],p[5]); W.camera.updateMatrixWorld(true); s.x=p[0];s.z=p[2];
        for(let i=0;i<4;i++)W.update(.3,s); W.camera.position.set(p[0],p[1],p[2]); W.camera.lookAt(p[3],p[4],p[5]); W.camera.updateMatrixWorld(true);
        W.renderer.info.reset(); if(window.VS_FX&&VS_FX.render)VS_FX.render(W.scene.children.find(o=>o.material&&o.material.uniforms&&o.material.uniforms.horizon)); else W.renderer.render(W.scene,W.camera); out.push(W.renderer.info.render.calls+'/'+W.renderer.info.render.triangles); g.drawImage(W.renderer.domElement,(n%2)*w,(n>>1)*h,w,h);});
      window.__j=c.toDataURL('image/jpeg',.9); return L.length+' locales · '+out.join(' ')})()`);
    if (/sin locales/.test(r)) { console.log(id, r); continue; }
    const d = await b.ev('window.__j'); fs.writeFileSync(path.join(__dirname, '_shots', pre + '-local-' + id + '.jpg'), Buffer.from(d.split(',')[1], 'base64'));
    console.log(id, r);
  }
  if (b.errors.length) console.log('ERRORES', [...new Set(b.errors)].slice(0, 6)); await b.close();
})().catch(e => { console.error(e); process.exit(1); });
