const https=require('https'),crypto=require('crypto');
const ask=u=>new Promise(done=>{const t=Date.now();const r=https.request({host:'radio-atlas-kiwi-bridge.ossam-hashim.workers.dev',path:'/kiwi/ws?receiver='+encodeURIComponent(u),headers:{Origin:'https://samotech.github.io',Connection:'Upgrade',Upgrade:'websocket','Sec-WebSocket-Version':'13','Sec-WebSocket-Key':crypto.randomBytes(16).toString('base64')}});
const end=m=>{console.log('BR',u,m,Date.now()-t+'ms');r.destroy();done()};
r.on('upgrade',()=>end('101 OPEN'));r.on('response',x=>{let b='';x.on('data',d=>b+=d);x.on('end',()=>end(x.statusCode+' '+b.slice(0,200)))});r.on('error',e=>end('err '+e.message));setTimeout(()=>end('timeout'),30000).unref();r.end()});
(async()=>{for(const u of ['http://cyp.twrmon.net:8073','http://not-listed.example.com:8073','http://jnb.twrmon.net:8073'])await ask(u);process.exit(0)})();
