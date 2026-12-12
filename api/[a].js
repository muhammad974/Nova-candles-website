// NOVA Candles API (Vercel serverless). One file, routes by /api/<name>.
// Needs: Upstash Redis (Vercel Marketplace) + env ADMIN_USERNAME, ADMIN_PASSWORD, ADMIN_SECRET
const crypto=require('crypto');
const seed=require('./_seed.json');
const COUPONS={NOVA10:10}; // coupon code : percent off the candles subtotal
const DELIVERY={cod:{Karachi:200,default:300},online:{Karachi:150,default:200},freeOver:null,codFee:0}; // keep same as CONFIG.delivery on the site
const find=(...n)=>{const k=Object.keys(process.env).find(k=>n.some(x=>k===x||k.endsWith('_'+x)));return k?process.env[k]:undefined}; // works with any custom prefix
const URL_=find('KV_REST_API_URL','UPSTASH_REDIS_REST_URL'),TOK=find('KV_REST_API_TOKEN','UPSTASH_REDIS_REST_TOKEN');
const REDIS=find('REDIS_URL'); // Redis Cloud / any standard redis:// or rediss:// URL (no npm package needed)
const net=require('net'),tls=require('tls');
function parse(b,o){if(o>=b.length)return null;const t=String.fromCharCode(b[o]),e=b.indexOf('\r\n',o);if(e<0)return null;const l=b.toString('utf8',o+1,e);
 if(t==='+')return[l,e+2];if(t==='-')return[new Error(l),e+2];if(t===':')return[+l,e+2];
 if(t==='$'){const n=+l;if(n<0)return[null,e+2];if(b.length<e+2+n+2)return null;return[b.toString('utf8',e+2,e+2+n),e+2+n+2]}
 if(t==='*'){const n=+l;let q=e+2;const a=[];for(let k=0;k<n;k++){const r=parse(b,q);if(!r)return null;a.push(r[0]);q=r[1]}return[a,q]}return[null,e+2]}
const enc=a=>Buffer.concat([Buffer.from('*'+a.length+'\r\n'),...a.map(x=>{const b=Buffer.from(String(x));return Buffer.concat([Buffer.from('$'+b.length+'\r\n'),b,Buffer.from('\r\n')])})]);
function tcp(c){return new Promise((ok,no)=>{const u=new URL(REDIS),sec=u.protocol==='rediss:',o={host:u.hostname,port:+u.port||6379,servername:u.hostname},s=sec?tls.connect(o):net.connect(o),need=u.password?2:1;let buf=Buffer.alloc(0),got=[],done=false;
 const fin=(f,v)=>{if(done)return;done=true;clearTimeout(t);s.destroy();f(v)},t=setTimeout(()=>fin(no,new Error('Database timeout')),8000);
 s.on('error',e=>fin(no,e));
 s.on(sec?'secureConnect':'connect',()=>{if(u.password)s.write(enc(['AUTH',decodeURIComponent(u.username||'default'),decodeURIComponent(u.password)]));s.write(enc(c))});
 s.on('data',d=>{buf=Buffer.concat([buf,d]);let r;while((r=parse(buf,0))){buf=buf.subarray(r[1]);if(r[0] instanceof Error)return fin(no,r[0]);got.push(r[0]);if(got.length===need)return fin(ok,got[need-1])}})})}
const R=async(...c)=>{if(URL_&&TOK){const r=await fetch(URL_,{method:'POST',headers:{Authorization:'Bearer '+TOK},body:JSON.stringify(c)});const j=await r.json();if(j.error)throw new Error(j.error);return j.result}if(REDIS)return tcp(c);throw new Error('Database not connected')};
const b64=s=>Buffer.from(s).toString('base64url');
const secret=()=>process.env.ADMIN_SECRET||crypto.createHash('sha256').update('nova'+(process.env.ADMIN_PASSWORD||'')).digest('hex');
const sign=p=>{const d=b64(JSON.stringify(p));return d+'.'+crypto.createHmac('sha256',secret()).update(d).digest('base64url')};
const verify=t=>{try{const[d,s]=String(t).split('.');const e=crypto.createHmac('sha256',secret()).update(d).digest('base64url');if(s.length!==e.length||!crypto.timingSafeEqual(Buffer.from(s),Buffer.from(e)))return null;const p=JSON.parse(Buffer.from(d,'base64url'));return p.exp>Date.now()?p:null}catch(e){return null}};
const same=(a,b)=>{const x=crypto.createHash('sha256').update(String(a)).digest(),y=crypto.createHash('sha256').update(String(b)).digest();return crypto.timingSafeEqual(x,y)};
const clean=(v,n=300)=>{v=String(v==null?'':v).replace(/[<>]/g,'').trim().slice(0,n);return v==='-'?'':v};
const ip=req=>String(req.headers['x-forwarded-for']||'').split(',')[0].trim()||'x';
async function catalog(){const v=await R('GET','nova:products');return v?JSON.parse(v):seed}
function price(p,v){return p.sizes&&p.sizes[v]!=null?+p.sizes[v]:+p.price}

// ---- Web Push (no npm packages): VAPID (RFC 8292) + aes128gcm encryption (RFC 8291) ----
const sid=e=>crypto.createHash('sha256').update(String(e)).digest('hex').slice(0,24);
async function vapid(){let v=await R('GET','nova:vapid');if(!v){const k=crypto.generateKeyPairSync('ec',{namedCurve:'prime256v1'});await R('SET','nova:vapid',JSON.stringify({pub:k.publicKey.export({format:'der',type:'spki'}).subarray(-65).toString('base64url'),priv:k.privateKey.export({format:'der',type:'pkcs8'}).toString('base64url')}),'NX');v=await R('GET','nova:vapid')}return JSON.parse(v)}
const hk=(ikm,salt,info,n)=>Buffer.from(crypto.hkdfSync('sha256',ikm,salt,info,n));
async function pushOne(sub,payload,vp){
 const hd=b64(JSON.stringify({typ:'JWT',alg:'ES256'})),pl=b64(JSON.stringify({aud:new URL(sub.endpoint).origin,exp:Math.floor(Date.now()/1000)+43200,sub:'mailto:'+(process.env.ADMIN_EMAIL||'shopnovacandles@gmail.com')})),
  sig=crypto.sign('sha256',Buffer.from(hd+'.'+pl),{key:crypto.createPrivateKey({key:Buffer.from(vp.priv,'base64url'),format:'der',type:'pkcs8'}),dsaEncoding:'ieee-p1363'}).toString('base64url'),
  ua=Buffer.from(sub.keys.p256dh,'base64url'),auth=Buffer.from(sub.keys.auth,'base64url'),e=crypto.createECDH('prime256v1');e.generateKeys();
 const as=e.getPublicKey(),prk=hk(e.computeSecret(ua),auth,Buffer.concat([Buffer.from('WebPush: info\0'),ua,as]),32),salt=crypto.randomBytes(16),
  cek=hk(prk,salt,Buffer.from('Content-Encoding: aes128gcm\0'),16),nonce=hk(prk,salt,Buffer.from('Content-Encoding: nonce\0'),12),c=crypto.createCipheriv('aes-128-gcm',cek,nonce),
  ct=Buffer.concat([c.update(Buffer.concat([Buffer.from(payload),Buffer.from([2])])),c.final(),c.getAuthTag()]),rs=Buffer.alloc(4);rs.writeUInt32BE(4096);
 const r=await fetch(sub.endpoint,{method:'POST',headers:{Authorization:'vapid t='+hd+'.'+pl+'.'+sig+', k='+vp.pub,'Content-Encoding':'aes128gcm','Content-Type':'application/octet-stream',TTL:'86400',Urgency:'high'},body:Buffer.concat([salt,rs,Buffer.from([65]),as,ct])});
 return r.status}
async function notify(o,test){const all=await R('HGETALL','nova:push')||[];if(all.length<2)return 0;const vp=await vapid(),n=o?o.items.reduce((a,i)=>a+i.qty,0):0,
 payload=JSON.stringify(test?{title:'Test notification',body:'Order alerts are working on this phone.',url:'/admin.html',tag:'nova-test'}:{title:'New order '+o.id+': Rs. '+o.total.toLocaleString('en-PK'),body:o.c.name+', '+o.c.city+', '+n+' item'+(n>1?'s':''),url:'/admin.html#orders',tag:'order-'+o.id});let sent=0;
 await Promise.all(all.filter((_,i)=>i%2===0).map(async(k,i)=>{try{const sub=JSON.parse(all[i*2+1]),st=await pushOne(sub,payload,vp);if(st>=200&&st<300)sent++;else if(st===404||st===410)await R('HDEL','nova:push',k)}catch(e){}}));return sent}

// ---- Meta Conversions API: sends the Purchase from the server (needs META_CAPI_TOKEN in Vercel) ----
const sha=v=>v?crypto.createHash('sha256').update(String(v).trim().toLowerCase()).digest('hex'):undefined;
async function capi(o,req,b){const tok=process.env.META_CAPI_TOKEN;if(!tok)return;
 let ph=String(o.c.phone||'').replace(/\D/g,'');if(ph.startsWith('0'))ph='92'+ph.slice(1);
 const nm=String(o.c.name||'').trim().split(/\s+/),ud={ph:ph?[sha(ph)]:undefined,em:o.c.email?[sha(o.c.email)]:undefined,fn:sha(nm[0]),ln:nm.length>1?sha(nm.slice(1).join(' ')):undefined,ct:sha(String(o.c.city||'').replace(/[^a-z]/gi,'')),country:sha('pk'),external_id:ph?[sha(ph)]:undefined,client_ip_address:ip(req)!=='x'?ip(req):undefined,client_user_agent:req.headers['user-agent']||undefined,fbp:clean(b.fbp||'',120)||undefined,fbc:clean(b.fbc||'',200)||undefined},
  ev={event_name:'Purchase',event_time:Math.floor(Date.now()/1000),event_id:o.id,event_source_url:req.headers.referer||'https://novacandles.online/',action_source:'website',user_data:ud,custom_data:{value:o.total,currency:'PKR',content_type:'product',content_ids:o.items.map(i=>String(i.id)),contents:o.items.map(i=>({id:String(i.id),quantity:i.qty,item_price:i.price})),num_items:o.items.reduce((n,i)=>n+i.qty,0),order_id:o.id}},
  body={data:[ev],access_token:tok};if(process.env.META_TEST_CODE)body.test_event_code=process.env.META_TEST_CODE;
 try{const r=await fetch('https://graph.facebook.com/'+(process.env.META_PIXEL_ID||'1138346595671233')+'/events',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});return r.status}catch(e){}}
module.exports=async(req,res)=>{
 const a=req.query.a,m=req.method,body=req.body&&typeof req.body==='object'?req.body:{};
 const send=(c,o)=>{res.status(c).setHeader('Content-Type','application/json');res.end(JSON.stringify(o))};
 const authed=()=>verify((req.headers.authorization||'').replace(/^Bearer /,''));
 try{
  if(a==='login'&&m==='POST'){
   if(!process.env.ADMIN_PASSWORD||!process.env.ADMIN_USERNAME)return send(500,{error:'ADMIN_USERNAME / ADMIN_PASSWORD are not set in Vercel'});
   const k='nova:rl:'+ip(req);let n=0;try{n=await R('INCR',k);if(n===1)await R('EXPIRE',k,900)}catch(e){}if(n>8)return send(429,{error:'Too many attempts. Try again in 15 minutes.'});
   if(!same(body.username||'',process.env.ADMIN_USERNAME)|!same(body.password||'',process.env.ADMIN_PASSWORD))return send(401,{error:'Wrong username or password'});
   try{await R('DEL',k)}catch(e){}return send(200,{token:sign({u:body.username,exp:Date.now()+12*36e5})})}
  if(a==='products'&&m==='GET'){
   if(req.query.seed&&authed())return send(200,{products:seed});const all=req.query.all&&authed();let l=await catalog();if(!all)l=l.filter(p=>!p.hidden);
   res.setHeader('Cache-Control',all?'no-store':'s-maxage=20, stale-while-revalidate=60');return send(200,{products:l})}
  if(a==='push'&&m==='GET'){const v=await vapid();res.setHeader('Cache-Control','no-store');return send(200,{key:v.pub})}
  if(a==='image'&&m==='GET'){
   const d=await R('GET','nova:img:'+String(req.query.id||'').replace(/\.\w+$/,'').replace(/[^\w-]/g,''));if(!d)return send(404,{error:'not found'});
   res.setHeader('Content-Type',d.slice(5,d.indexOf(';')));res.setHeader('Cache-Control','public, max-age=31536000, immutable');return res.end(Buffer.from(d.split(',')[1],'base64'))}
  if(a==='video'&&m==='GET'){ // chunked video stream (supports Range so phones can seek/play)
   const id=String(req.query.id||'').replace(/\.\w+$/,'').replace(/[^\w-]/g,''),mt=await R('GET','nova:vid:'+id+':m');if(!mt)return send(404,{error:'not found'});
   const M=JSON.parse(mt),ch=await R('MGET',...Array.from({length:M.total},(_,i)=>'nova:vid:'+id+':'+i));if(!ch||ch.some(x=>!x))return send(404,{error:'incomplete'});
   const buf=Buffer.concat(ch.map(x=>Buffer.from(x,'base64'))),n=buf.length,rg=/bytes=(\d*)-(\d*)/.exec(req.headers.range||'');
   res.setHeader('Content-Type',M.type);res.setHeader('Accept-Ranges','bytes');res.setHeader('Cache-Control','public, max-age=31536000, immutable');
   if(rg){let s=rg[1]===''?Math.max(0,n-(+rg[2]||0)):+rg[1],e=rg[1]===''||rg[2]===''?n-1:Math.min(+rg[2],n-1);if(s>e||s>=n){res.status(416).setHeader('Content-Range','bytes */'+n);return res.end()}
    res.status(206).setHeader('Content-Range','bytes '+s+'-'+e+'/'+n);res.setHeader('Content-Length',e-s+1);return res.end(buf.subarray(s,e+1))}
   res.setHeader('Content-Length',n);return res.end(buf)}
  if(a==='orders'&&m==='POST'){ // public: customer places order
   const k='nova:ro:'+ip(req),n=await R('INCR',k);if(n===1)await R('EXPIRE',k,3600);if(n>25)return send(429,{error:'Too many orders'});
   const c=body.customer||{},cat=await catalog(),items=[];
   for(const i of(Array.isArray(body.items)?body.items.slice(0,40):[])){const p=cat.find(x=>x.id===i.id);if(!p)continue;const v=clean(i.variant,40),q=Math.max(1,Math.min(20,parseInt(i.qty)||1));items.push({id:p.id,name:p.name,variant:v,qty:q,price:price(p,v)})}
   if(!items.length||clean(c.name).length<2||clean(c.address).length<5||clean(c.phone,30).length<8)return send(400,{error:'Invalid order'});
   const pay=/bank|easypaisa|online/i.test(body.pay)?String(body.pay).slice(0,40):'Cash on Delivery',cod=/cash/i.test(pay),kar=/karachi/i.test(c.city||'');
   const sub=items.reduce((s,i)=>s+i.price*i.qty,0);let del=(cod?DELIVERY.cod:DELIVERY.online)[kar?'Karachi':'default'];if(DELIVERY.freeOver!=null&&sub>=DELIVERY.freeOver)del=0;const fee=cod?DELIVERY.codFee:0,cp=String(body.coupon||'').trim().toUpperCase(),disc=COUPONS[cp]?Math.round(sub*COUPONS[cp]/100):0;
   const id='NV-'+String(await R('INCR','nova:seq')+1000);
   const o={id,t:Date.now(),status:'New',payment:'Pending',pay,items,sub,del,fee,disc,coupon:disc?cp:'',total:sub-disc+del+fee,tracking:'',note:'',
    c:{name:clean(c.name,80),phone:clean(c.phone,30),email:clean(c.email,80),city:clean(c.city,60),address:clean(c.address,300),landmark:clean(c.landmark,120),gift:clean(c.gift,300),instructions:clean(c.instructions,300),custom:clean(c.custom,300)}};
   await R('HSET','nova:orders',id,JSON.stringify(o));try{await Promise.race([Promise.all([notify(o),capi(o,req,body)]),new Promise(r=>setTimeout(r,4500))])}catch(e){}return send(200,{id,total:o.total})}
  if(!authed())return send(401,{error:'Please log in'});
  if(a==='push'&&m==='POST'){if(body.test)return send(200,{sent:await notify(null,true)});const s=body.subscription||{};if(!/^https:\/\//.test(s.endpoint||'')||!s.keys||!s.keys.p256dh||!s.keys.auth)return send(400,{error:'Invalid subscription'});
   if(((await R('HLEN','nova:push'))||0)>=20)return send(400,{error:'Too many devices'});await R('HSET','nova:push',sid(s.endpoint),JSON.stringify({endpoint:clean(s.endpoint,700),keys:{p256dh:clean(s.keys.p256dh,200),auth:clean(s.keys.auth,100)},t:Date.now()}));return send(200,{ok:true})}
  if(a==='push'&&m==='DELETE'){await R('HDEL','nova:push',sid(body.endpoint||''));return send(200,{ok:true})}
  if(a==='orders'&&m==='GET'){const r=await R('HGETALL','nova:orders')||[],l=[];for(let i=1;i<r.length;i+=2)l.push(JSON.parse(r[i]));return send(200,{orders:l.sort((x,y)=>y.t-x.t)})}
  if(a==='orders'&&m==='PATCH'){const v=await R('HGET','nova:orders',body.id);if(!v)return send(404,{error:'Order not found'});const o=JSON.parse(v);
   if(['New','Confirmed','Packed','Shipped','Delivered','Cancelled'].includes(body.status))o.status=body.status;
   if(['Pending','Paid','Refunded'].includes(body.payment))o.payment=body.payment;
   if(body.tracking!=null)o.tracking=clean(body.tracking,120);if(body.note!=null)o.note=clean(body.note,600);
   await R('HSET','nova:orders',o.id,JSON.stringify(o));return send(200,{order:o})}
  if(a==='orders'&&m==='DELETE'){await R('HDEL','nova:orders',String(req.query.id||''));return send(200,{ok:true})}
  if(a==='products'&&m==='PUT'){const l=(Array.isArray(body.products)?body.products:[]).slice(0,500).map(p=>({id:+p.id,name:clean(p.name,120),cat:clean(p.cat,20),price:+p.price||0,was:p.was?+p.was:null,best:!!p.best,isNew:!!p.isNew,hidden:!!p.hidden,gift:!!p.gift,
    variants:Array.isArray(p.variants)?p.variants.map(x=>clean(x,30)).filter(Boolean):[],sizes:p.sizes&&typeof p.sizes==='object'?Object.fromEntries(Object.entries(p.sizes).map(([k,v])=>[clean(k,30),+v||0])):null,
    img:clean(p.img,300),images:Array.isArray(p.images)?p.images.map(x=>clean(x,300)).filter(x=>/^(\/media\/|images\/|https?:)/.test(x)).slice(0,8):[],videos:Array.isArray(p.videos)?p.videos.map(x=>clean(x,300)).filter(x=>/^(\/video\/[\w.-]+|videos\/[\w.-]+|https?:\/\/.+)$/.test(x)).slice(0,3):[],fragrance:clean(p.fragrance,80),size:clean(p.size,60),wax:clean(p.wax,60),stock:clean(p.stock,80),desc:clean(p.desc,800)})).filter(p=>p.id&&p.name);
   await R('SET','nova:products',JSON.stringify(l));return send(200,{products:l})}
  if(a==='image'&&m==='POST'){const d=String(body.data||'');if(!/^data:image\/(webp|jpeg|png);base64,/.test(d)||d.length>900000)return send(400,{error:'Image too large or invalid'});
   const id=crypto.randomBytes(6).toString('hex');await R('SET','nova:img:'+id,d);return send(200,{url:'/media/'+id+'.'+d.slice(11,d.indexOf(';')).replace('jpeg','jpg')})}
  if(a==='blobup'&&m==='POST'){ // photo/video upload to Vercel Blob (raw bytes, Content-Type must be application/octet-stream, real type in ?t=)
   const BT=find('BLOB_READ_WRITE_TOKEN');if(!BT&&!process.env.BLOB_STORE_ID)return send(503,{error:'blob-off'});
   const t=String(req.query.t||''),ext={'image/webp':'webp','image/jpeg':'jpg','image/png':'png','video/mp4':'mp4','video/webm':'webm'}[t];
   if(!ext)return send(400,{error:'Only WebP, JPG, PNG, MP4 or WebM files'});
   const buf=Buffer.isBuffer(req.body)?req.body:null;if(!buf||!buf.length)return send(400,{error:'Empty upload'});if(buf.length>4400000)return send(413,{error:'File is too big (max 4.3 MB). For a bigger video paste a YouTube link.'});
   const{put}=await import('@vercel/blob');const r=await put('nova/'+(t[0]==='v'?'v':'i')+'-'+crypto.randomBytes(5).toString('hex')+'.'+ext,buf,{access:'public',contentType:t,addRandomSuffix:true,...(BT?{token:BT}:{})});return send(200,{url:r.url})}
  if(a==='migrate'&&m==='POST'){ // move photos/videos that products use from the database to Vercel Blob, delete the rest. Safe to run again until left=0.
   const BT=find('BLOB_READ_WRITE_TOKEN');if(!BT&&!process.env.BLOB_STORE_ID)return send(503,{error:'Vercel Blob is not connected yet'});
   const{put}=await import('@vercel/blob'),t0=Date.now(),used=new Set();JSON.stringify(await catalog()).replace(/\/(?:media|video)\/(\w+)/g,(_,i)=>used.add(i));
   const map={},keys=[];for(const pat of['nova:img:*','nova:vid:*']){let cur='0';do{const r=await R('SCAN',cur,'MATCH',pat,'COUNT',200);cur=String(r[0]);for(const k of r[1])keys.push(k)}while(cur!=='0')}
   let moved=0,removed=0,left=0;const seen=new Set();
   for(const k of keys){const[,kind,id,part]=k.split(':');if(kind==='vid'&&part!=='m'&&used.has(id))continue;
    if(Date.now()-t0>20000){if(!seen.has(id)){left++;seen.add(id)}continue}
    try{
     if(!used.has(id)){await R('DEL',k);removed++;continue}
     if(kind==='img'){const d=await R('GET',k);if(!d){await R('DEL',k);continue}const ty=d.slice(5,d.indexOf(';')),ex=ty.split('/')[1].replace('jpeg','jpg');
      const r=await put('nova/i-'+id+'.'+ex,Buffer.from(d.split(',')[1],'base64'),{access:'public',contentType:ty,addRandomSuffix:true,...(BT?{token:BT}:{})});map[id]=r.url;await R('DEL',k);moved++}
     else{const M=JSON.parse(await R('GET','nova:vid:'+id+':m')||'null');if(!M){await R('DEL',k);continue}const ch=await R('MGET',...Array.from({length:M.total},(_,i)=>'nova:vid:'+id+':'+i));
      if(ch.some(x=>!x)){left++;continue}const ex=M.type==='video/webm'?'webm':'mp4';
      const r=await put('nova/v-'+id+'.'+ex,Buffer.concat(ch.map(x=>Buffer.from(x,'base64'))),{access:'public',contentType:M.type,addRandomSuffix:true,...(BT?{token:BT}:{})});map[id]=r.url;
      for(let i=0;i<M.total;i++)await R('DEL','nova:vid:'+id+':'+i);await R('DEL','nova:vid:'+id+':m');moved++}
    }catch(e){left++}}
   if(Object.keys(map).length){const v=await R('GET','nova:products');if(v){await R('SET','nova:products',v.replace(/\/(?:media|video)\/(\w+)\.\w+/g,(x,i)=>map[i]||x))}}
   return send(200,{moved,removed,left})}
  if(a==='cleanup'&&m==='POST'){ // delete photos/videos stored in the database that no saved product uses (frees memory)
   const used=new Set();JSON.stringify(await catalog()).replace(/\/(?:media|video)\/(\w+)/g,(_,i)=>used.add(i));let n=0;
   for(const pat of['nova:img:*','nova:vid:*']){let cur='0';do{const r=await R('SCAN',cur,'MATCH',pat,'COUNT',200);cur=String(r[0]);for(const k of r[1]){if(!used.has(k.split(':')[2])){await R('DEL',k);n++}}}while(cur!=='0')}
   return send(200,{removed:n})}
  if(a==='video'&&m==='POST'){const id=String(body.id||''),n=+body.n,t=+body.total,d=String(body.data||'');
   if(!/^[a-f0-9]{12}$/.test(id)||!(t>=1&&t<=10)||!(n>=0&&n<t)||!/^[A-Za-z0-9+/=]+$/.test(d)||d.length>520000)return send(400,{error:'Invalid video chunk'});
   const type=body.type==='video/webm'?'video/webm':'video/mp4';await R('SET','nova:vid:'+id+':'+n,d);await R('SET','nova:vid:'+id+':m',JSON.stringify({total:t,type}));
   return send(200,{url:'/video/'+id+'.'+(type==='video/webm'?'webm':'mp4')})}
  send(404,{error:'Not found'})
 }catch(e){send(500,{error:String(e.message||e)})}
};
