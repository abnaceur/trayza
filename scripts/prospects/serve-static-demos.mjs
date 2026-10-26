import http from 'node:http';
import {open,realpath,readFile} from 'node:fs/promises';
import {resolve,extname,sep} from 'node:path';
const root=await realpath(resolve(process.env.DEMO_EXPORT_DIR||'apps/backend/packages/api/private/hall-assets/prospects/demo-export'));
let nativeLocations={};
try{nativeLocations=JSON.parse(await readFile(resolve(root,'native-locations.json'),'utf8'));}catch(e){if(e.code!=='ENOENT')throw e;}
const types={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.webp':'image/webp','.png':'image/png','.svg':'image/svg+xml','.pdf':'application/pdf','.woff2':'font/woff2','.woff':'font/woff','.ttf':'font/ttf'};
const server=http.createServer(async(req,res)=>{
 res.setHeader('X-Robots-Tag','noindex, nofollow, noarchive');res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Referrer-Policy','no-referrer');res.setHeader('Cache-Control','private, no-store');res.setHeader('Content-Security-Policy',"default-src 'none'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; font-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'");
 if(!['GET','HEAD'].includes(req.method)){res.writeHead(405,{Allow:'GET, HEAD'});return res.end();}
 let handle;
 try{
  const url=new URL(req.url,'http://local');let route=decodeURIComponent(url.pathname);
  if(!/^\/prospects(?:\/[a-zA-Z0-9_.-]+)*\/?$/.test(route)||route.includes('..'))throw Error('route');
  const slug=route.match(/^\/prospects\/([a-zA-Z0-9_-]+)\/?$/)?.[1];
  if(slug && nativeLocations[slug]){const destination=new URL(nativeLocations[slug]);if(destination.origin!=='https://app.trayza.tech'||!destination.pathname.startsWith('/halls/'))throw Error('destination');res.writeHead(302,{Location:destination.href});return res.end();}
  if(!extname(route))route=route.replace(/\/$/,'')+'/index.html';
  const file=await realpath(resolve(root,'.'+route));if(!file.startsWith(root+sep)||!types[extname(file)])throw Error('file');
  handle=await open(file,'r');const stat=await handle.stat();if(!stat.isFile())throw Error('file');
  res.writeHead(200,{'Content-Type':types[extname(file)],'Content-Length':stat.size});if(req.method==='HEAD'){await handle.close();return res.end();}
  const stream=handle.createReadStream();stream.on('error',()=>res.destroy());stream.pipe(res);
 }catch{if(handle)await handle.close().catch(()=>{});if(!res.headersSent)res.writeHead(404);res.end('Not found');}
});
server.requestTimeout=15000;server.headersTimeout=10000;server.listen(Number(process.env.PORT||3112),process.env.HOST||'127.0.0.1',()=>console.log('Read-only demonstration preview server ready'));
