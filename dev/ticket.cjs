// Captura del ticket del cupón en el resultado: node dev/ticket.cjs [url]
const {open}=require('./cdp.cjs'),W=n=>new Promise(r=>setTimeout(r,n)),U=process.argv[2]||'http://localhost:4180/';
(async()=>{for(const [n,o] of [['d',{w:1280,h:720}],['m',{w:390,h:844,mobile:1,dpr:1.5}],['h',{w:844,h:390,mobile:1,dpr:1.5}]]){const b=await open(U,o);
await b.ev("VS_UI.showEnd({score:5200,best:5200,time:72,completed:true,stats:{}})");await W(1800);await b.shot(`${__dirname}/_shots/ui/tk-${n}-top.jpg`);await b.ev("document.querySelector('.prize').scrollIntoView({block:'center'})");await W(300);await b.shot(`${__dirname}/_shots/ui/tk-${n}-premio.jpg`);
await b.ev("document.querySelector('.ticket').scrollIntoView({block:'center'})");await W(600);await b.shot(`${__dirname}/_shots/ui/tk-${n}.jpg`);
console.log(n,await b.ev("(()=>{const t=document.querySelector('.ticket'),r=t.getBoundingClientRect(),s=document.querySelector('[data-screen=end]');return JSON.stringify({w:r.width|0,h:r.height|0,code:document.getElementById('cp-code').textContent,href:t.querySelector('.tk-go').href,desborde:s.scrollWidth>s.clientWidth,btn:[...t.querySelectorAll('.btn')].every(x=>x.scrollWidth<=x.clientWidth+1)})})()"),b.errors.filter(e=>!/warning/.test(e)));await b.close()}})()
// sin completar VANS: no hay cupón
if (process.argv[3] !== 'solo') (async()=>{const {open}=require('./cdp.cjs'),W=n=>new Promise(r=>setTimeout(r,n)),U=process.argv[2]||'http://localhost:4180/';for(const [n,o] of [['d',{w:1280,h:720}],['m',{w:390,h:844,mobile:1,dpr:1.5}]]){const b=await open(U,o);
await b.ev("VS_UI.showEnd({score:900,best:900,time:90,completed:false,stats:{}})");await W(1800);await b.ev("document.querySelector('.prize').scrollIntoView({block:'center'})");await W(300);await b.shot(`${__dirname}/_shots/ui/tk-${n}-sin.jpg`);
console.log(n,'sin completar: ticket',await b.ev("!!document.querySelector('.ticket')"),b.errors.filter(e=>!/warning/.test(e)));await b.close()}})();
