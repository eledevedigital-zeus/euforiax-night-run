// Contacto de vistas para revisar el mundo: vista(id, [[x,y,z, tx,ty,tz], ...]) pega una imagen encima de la página (6 vistas máx.)
window.vista = async function (id, views) {
  window.requestAnimationFrame = () => 0;
  const W = VS_World, w = 600, h = 400;
  W.load(VS_LEVELS[id]); await new Promise(r => setTimeout(r, 2500));
  W.renderer.setPixelRatio(1); W.renderer.setSize(w, h, false); W.camera.aspect = w / h; W.camera.updateProjectionMatrix();
  const c = document.createElement('canvas'); c.width = w * 2; c.height = h * Math.ceil(views.length / 2); const g = c.getContext('2d'); const out = [];
  views.forEach((v, n) => {
    const put = () => { W.setFocus(v[3], v[5]); W.camera.position.set(v[0], v[1], v[2]); W.camera.lookAt(v[3], v[4], v[5]); W.camera.updateMatrixWorld(); };
    for (let i = 0; i < 10; i++) { put(); W.update(0.03, null); } put();
    W.renderer.info.reset(); W.renderer.render(W.scene, W.camera); out.push(W.renderer.info.render.calls + '/' + W.renderer.info.render.triangles);
    g.drawImage(W.renderer.domElement, (n % 2) * w, (n >> 1) * h, w, h);
  });
  const old = document.getElementById('vista'); if (old) old.remove();
  const im = new Image(); im.id = 'vista'; im.src = c.toDataURL('image/jpeg', 0.9); im.style.cssText = 'position:fixed;inset:0;height:100%;z-index:99999;background:#000'; document.body.appendChild(im);
  return out.join(' ');
};
