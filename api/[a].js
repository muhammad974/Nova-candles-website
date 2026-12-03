// NOVA Candles API (Vercel serverless). One file, routes by /api/<name>.
// Needs: Upstash Redis (Vercel Marketplace) + env ADMIN_USERNAME, ADMIN_PASSWORD, ADMIN_SECRET
const crypto=require('crypto');
const seed=require('./_seed.json');
const DELIVERY={cod:{Karachi:200,default:300},online:{Karachi:150,default:200},freeOver:null,codFee:0}; // keep same as CONFIG.delivery on the site
const URL_=process.env.KV_REST_API_URL||process.env.UPSTASH_REDIS_REST_URL,TOK=process.env.KV_REST_API_TOKEN||process.env.UPSTASH_REDIS_REST_TOKEN;
const R=async(...c)=>{if(!URL_||!TOK)throw new Error('Database not connected');const r=await fetch(URL_,{method:'POST',headers:{Authorization:'Bearer '+TOK},body:JSON.stringify(c)});const j=await r.json();if(j.error)throw new Error(j.error);return j.result};
const b64=s=>Buffer.from(s).toString('base64url');
const secret=()=>process.env.ADMIN_SECRET||crypto.createHash('sha256').update('nova'+(process.env.ADMIN_PASSWORD||'')).digest('hex');
const sign=p=>{const d=b64(JSON.stringify(p));return d+'.'+crypto.createHmac('sha256',secret()).update(d).digest('base64url')};
const verify=t=>{try{const[d,s]=String(t).split('.');const e=crypto.createHmac('sha256',secret()).update(d).digest('base64url');if(s.length!==e.length||!crypto.timingSafeEqual(Buffer.from(s),Buffer.from(e)))return null;const p=JSON.parse(Buffer.from(d,'base64url'));return p.exp>Date.now()?p:null}catch(e){return null}};
const same=(a,b)=>{const x=crypto.createHash('sha256').update(String(a)).digest(),y=crypto.createHash('sha256').update(String(b)).digest();return crypto.timingSafeEqual(x,y)};
const clean=(v,n=300)=>{v=String(v==null?'':v).replace(/[<>]/g,'').trim().slice(0,n);return v==='-'?'':v};
const ip=req=>String(req.headers['x-forwarded-for']||'').split(',')[0].trim()||'x';
async function catalog(){const v=await R('GET','nova:products');return v?JSON.parse(v):seed}
function price(p,v){return p.sizes&&p.sizes[v]!=null?+p.sizes[v]:+p.price}
module.exports=async(req,res)=>{
 const a=req.query.a,m=req.method,body=req.body&&typeof req.body==='object'?req.body:{};
 const send=(c,o)=>{res.status(c).setHeader('Content-Type','application/json');res.end(JSON.stringify(o))};
 const authed=()=>verify((req.headers.authorization||'').replace(/^Bearer /,''));
 try{
  if(a==='login'&&m==='POST'){
   if(!process.env.ADMIN_PASSWORD||!process.env.ADMIN_USERNAME)return send(500,{error:'ADMIN_USERNAME / ADMIN_PASSWORD are not set in Vercel'});
   const k='nova:rl:'+ip(req),n=await R('INCR',k);if(n===1)await R('EXPIRE',k,900);if(n>8)return send(429,{error:'Too many attempts. Try again in 15 minutes.'});
   if(!same(body.username||'',process.env.ADMIN_USERNAME)|!same(body.password||'',process.env.ADMIN_PASSWORD))return send(401,{error:'Wrong username or password'});
   await R('DEL',k);return send(200,{token:sign({u:body.username,exp:Date.now()+12*36e5})})}
  if(a==='products'&&m==='GET'){
   if(req.query.seed&&authed())return send(200,{products:seed});const all=req.query.all&&authed();let l=await catalog();if(!all)l=l.filter(p=>!p.hidden);
   res.setHeader('Cache-Control',all?'no-store':'s-maxage=20, stale-while-revalidate=60');return send(200,{products:l})}
  if(a==='image'&&m==='GET'){
   const d=await R('GET','nova:img:'+String(req.query.id||'').replace(/\.\w+$/,'').replace(/[^\w-]/g,''));if(!d)return send(404,{error:'not found'});
   res.setHeader('Content-Type',d.slice(5,d.indexOf(';')));res.setHeader('Cache-Control','public, max-age=31536000, immutable');return res.end(Buffer.from(d.split(',')[1],'base64'))}
  if(a==='orders'&&m==='POST'){ // public: customer places order
   const k='nova:ro:'+ip(req),n=await R('INCR',k);if(n===1)await R('EXPIRE',k,3600);if(n>25)return send(429,{error:'Too many orders'});
   const c=body.customer||{},cat=await catalog(),items=[];
   for(const i of(Array.isArray(body.items)?body.items.slice(0,40):[])){const p=cat.find(x=>x.id===i.id);if(!p)continue;const v=clean(i.variant,40),q=Math.max(1,Math.min(20,parseInt(i.qty)||1));items.push({id:p.id,name:p.name,variant:v,qty:q,price:price(p,v)})}
   if(!items.length||clean(c.name).length<2||clean(c.address).length<5||clean(c.phone,30).length<8)return send(400,{error:'Invalid order'});
   const pay=/bank|easypaisa|online/i.test(body.pay)?String(body.pay).slice(0,40):'Cash on Delivery',cod=/cash/i.test(pay),kar=/karachi/i.test(c.city||'');
   const sub=items.reduce((s,i)=>s+i.price*i.qty,0);let del=(cod?DELIVERY.cod:DELIVERY.online)[kar?'Karachi':'default'];if(DELIVERY.freeOver!=null&&sub>=DELIVERY.freeOver)del=0;const fee=cod?DELIVERY.codFee:0;
   const id='NV-'+String(await R('INCR','nova:seq')+1000);
   const o={id,t:Date.now(),status:'New',payment:'Pending',pay,items,sub,del,fee,total:sub+del+fee,tracking:'',note:'',
    c:{name:clean(c.name,80),phone:clean(c.phone,30),email:clean(c.email,80),city:clean(c.city,60),address:clean(c.address,300),landmark:clean(c.landmark,120),gift:clean(c.gift,300),instructions:clean(c.instructions,300),custom:clean(c.custom,300)}};
   await R('HSET','nova:orders',id,JSON.stringify(o));return send(200,{id,total:o.total})}
  if(!authed())return send(401,{error:'Please log in'});
  if(a==='orders'&&m==='GET'){const r=await R('HGETALL','nova:orders')||[],l=[];for(let i=1;i<r.length;i+=2)l.push(JSON.parse(r[i]));return send(200,{orders:l.sort((x,y)=>y.t-x.t)})}
  if(a==='orders'&&m==='PATCH'){const v=await R('HGET','nova:orders',body.id);if(!v)return send(404,{error:'Order not found'});const o=JSON.parse(v);
   if(['New','Confirmed','Packed','Shipped','Delivered','Cancelled'].includes(body.status))o.status=body.status;
   if(['Pending','Paid','Refunded'].includes(body.payment))o.payment=body.payment;
   if(body.tracking!=null)o.tracking=clean(body.tracking,120);if(body.note!=null)o.note=clean(body.note,600);
   await R('HSET','nova:orders',o.id,JSON.stringify(o));return send(200,{order:o})}
  if(a==='orders'&&m==='DELETE'){await R('HDEL','nova:orders',String(req.query.id||''));return send(200,{ok:true})}
  if(a==='products'&&m==='PUT'){const l=(Array.isArray(body.products)?body.products:[]).slice(0,500).map(p=>({id:+p.id,name:clean(p.name,120),cat:clean(p.cat,20),price:+p.price||0,was:p.was?+p.was:null,best:!!p.best,isNew:!!p.isNew,hidden:!!p.hidden,
    variants:Array.isArray(p.variants)?p.variants.map(x=>clean(x,30)).filter(Boolean):[],sizes:p.sizes&&typeof p.sizes==='object'?Object.fromEntries(Object.entries(p.sizes).map(([k,v])=>[clean(k,30),+v||0])):null,
    img:clean(p.img,300),fragrance:clean(p.fragrance,80),size:clean(p.size,60),wax:clean(p.wax,60),stock:clean(p.stock,80),desc:clean(p.desc,800)})).filter(p=>p.id&&p.name);
   await R('SET','nova:products',JSON.stringify(l));return send(200,{products:l})}
  if(a==='image'&&m==='POST'){const d=String(body.data||'');if(!/^data:image\/(webp|jpeg|png);base64,/.test(d)||d.length>900000)return send(400,{error:'Image too large or invalid'});
   const id=crypto.randomBytes(6).toString('hex');await R('SET','nova:img:'+id,d);return send(200,{url:'/media/'+id+'.'+d.slice(11,d.indexOf(';')).replace('jpeg','jpg')})}
  send(404,{error:'Not found'})
 }catch(e){send(500,{error:String(e.message||e)})}
};
