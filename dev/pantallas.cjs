// Capturas de todas las pantallas del menú en varios tamaños: node dev/pantallas.cjs <prefijo>
const {open}=require('./cdp.cjs'),W=n=>new Promise(r=>setTimeout(r,n)),pre=process.argv[2]||'p';
(async()=>{for(const [n,o] of [['d',{w:1280,h:720}],['m',{w:390,h:844,mobile:1,dpr:1.5}],['h',{w:844,h:390,mobile:1,dpr:1.5}]]){const b=await open('http://localhost:4180/',o);
for(const s of ['lang','lead','country','city','rider','brief']){try{await b.ev(`(()=>{VS_UI.screen('${s}');window.scrollTo(0,0)})()`);await W(1500);await b.shot(`${__dirname}/_shots/ui/${pre}-${n}-${s}.jpg`)}catch(e){console.log(s,String(e).slice(0,200))}}
await b.ev("VS_UI.showEnd({score:5000,best:5200,time:80,completed:true,stats:{}})");await W(1600);await b.shot(`${__dirname}/_shots/ui/${pre}-${n}-end.jpg`);
await b.ev("VS_UI.showEnd({score:100,best:5200,time:240,completed:false,stats:{}})");await W(1400);await b.shot(`${__dirname}/_shots/ui/${pre}-${n}-end0.jpg`);
console.log(n,b.errors.filter(e=>!/warning/.test(e)).slice(0,5));await b.close()}})()
