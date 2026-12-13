// Capturas de la partida en celular horizontal (y otros tamaños): node dev/juego-h.cjs <prefijo>
const {open}=require('./cdp.cjs'),W=n=>new Promise(r=>setTimeout(r,n)),pre=process.argv[2]||'g';
(async()=>{for(const [n,o] of [['h',{w:844,h:390,mobile:1,dpr:1.5}],['s',{w:640,h:360,mobile:1,dpr:1.5}],['d',{w:1280,h:720}]]){const b=await open('http://localhost:4180/',o);
await b.ev("VS_UI.screen('brief')");await W(1300);await b.ev("document.getElementById('start-btn').click()");
for(const t of [1500,3500,7000,12000]){await W(t===1500?1500:t-([1500,3500,7000,12000][[1500,3500,7000,12000].indexOf(t)-1]));await b.shot(`${__dirname}/_shots/ui/${pre}-${n}-${t}.jpg`)}
const vis=await b.ev("[...document.querySelectorAll('body *')].filter(e=>{const r=e.getBoundingClientRect(),s=getComputedStyle(e);return r.width>40&&r.height>14&&s.visibility!=='hidden'&&s.display!=='none'&&+s.opacity>0.05&&e.childElementCount===0&&e.textContent.trim()&&r.top>innerHeight*.2&&r.bottom<innerHeight*.8&&r.left>innerWidth*.15&&r.right<innerWidth*.85}).map(e=>(e.id||e.className)+': '+e.textContent.trim().slice(0,40)).slice(0,15)");
console.log(n,vis,b.errors.filter(e=>!/warning/.test(e)).slice(0,4));await b.close()}})()
