// Mide peso descargado y tiempos con red 4G simulada: node dev/carga-4g.cjs [url]
const {open}=require('./cdp.cjs'),W=n=>new Promise(r=>setTimeout(r,n)),URL=process.argv[2]||'http://localhost:4180/';
const NETS={'4G rapido':{d:9000,u:1500,l:60},'4G lento':{d:1600,u:750,l:150}};
(async()=>{for(const [name,n] of Object.entries(NETS)){const b=await open('about:blank',{w:390,h:844,mobile:1,dpr:2,wait:300});
const reqs={};let bytes=0;
await b.send('Network.emulateNetworkConditions',{offline:false,latency:n.l,downloadThroughput:n.d*1000/8,uploadThroughput:n.u*1000/8});
await b.send('Emulation.setCPUThrottlingRate',{rate:4});
const t0=Date.now();await b.send('Page.navigate',{url:URL});
let ok=0;for(let i=0;i<240&&!ok;i++){await W(250);ok=await b.ev("!!(window.VS_UI&&document.querySelector('[data-screen]:not([hidden])'))").catch(()=>0)}
const tMenu=Date.now()-t0;
const perf=await b.ev("JSON.stringify(performance.getEntriesByType('resource').reduce((a,e)=>{a.n++;a.t+=e.transferSize;a.d+=e.decodedBodySize;return a},{n:0,t:0,d:0}))");
await b.ev("VS_UI.screen('brief')");await W(1500);const t1=Date.now();await b.ev("document.getElementById('start-btn').click()");
let fps=0;await W(6000);fps=await b.ev("new Promise(r=>{let n=0,s=performance.now();(function f(){n++;if(performance.now()-s<3000)requestAnimationFrame(f);else r(Math.round(n/3))})()})");
const perf2=await b.ev("JSON.stringify(performance.getEntriesByType('resource').reduce((a,e)=>{a.n++;a.t+=e.transferSize;a.d+=e.decodedBodySize;return a},{n:0,t:0,d:0}))");
const mem=await b.ev("performance.memory?Math.round(performance.memory.usedJSHeapSize/1048576):0");
console.log(name,'| menu listo en',(tMenu/1000).toFixed(1)+'s | al entrar:',perf,'| tras 9s de partida:',perf2,'| fps (CPU x4 mas lenta):',fps,'| memoria JS MB:',mem);await b.close()}})()
