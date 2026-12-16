// Can the bridge reach the TWR family of receivers that GitHub's own addresses cannot?
const B='wss://radio-atlas-kiwi-bridge.ossam-hashim.workers.dev/kiwi/ws?receiver=';
const L=['http://cyp.twrmon.net:8073','http://cyp.twrmon.net:8073','http://jnb.twrmon.net:8073','http://nbo.twrmon.net:8073','http://ktm.twrmon.net:8073'];
(async()=>{for(const u of L){await new Promise(done=>{const t0=Date.now();let n=0,txt=[];const w=new WebSocket(B+encodeURIComponent(u),{headers:{Origin:'https://samotech.github.io'}});w.binaryType='arraybuffer';
const end=m=>{console.log('BR',u,m,Date.now()-t0+'ms','frames',n,txt.join(' / ').slice(0,300));try{w.close()}catch{}done()};
w.onopen=()=>{txt.push('open');w.send('SET auth t=kiwi p=')};w.onmessage=e=>{n++;const b=typeof e.data==='string'?e.data:Buffer.from(e.data).toString('latin1');if(txt.length<6)txt.push(b.replace(/[^ -~]/g,'').slice(0,90));if(n>8)end('RECEIVES')};w.onerror=e=>txt.push('err '+(e.message||''));w.onclose=e=>end('closed '+e.code+' '+e.reason);setTimeout(()=>end('timeout'),20000)})
try{const r=await fetch(B.replace('wss','https')+encodeURIComponent(u),{headers:{Origin:'https://samotech.github.io'}});console.log('BR http',u,r.status,(await r.text()).slice(0,200))}catch(e){console.log(e.message)}}process.exit(0)})();
