"""Archive source photographs for verification. No usage permission or edit approval is inferred."""
import json,hashlib,subprocess,io,time,os
from datetime import datetime,timezone
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor,as_completed
from PIL import Image
root=Path('apps/backend/packages/api/private/hall-assets');directory=root/'prospects/references';directory.mkdir(parents=True,exist_ok=True)
refs={}
for f in (root/'prospects/records').glob('*.json'):
 r=json.loads(f.read_text())
 for p in r['products']:
  ref=p.get('image',{}).get('reference',{})
  if ref.get('sourceUrl'):refs.setdefault(ref['sourceUrl'],[]).append({'restaurantId':r['id'],'productId':p['id']})
out=Path('data/prospects-100/reference-downloads.json');previous=json.loads(out.read_text()) if out.exists() else [];cached={r['sourceUrl']:r for r in previous if r.get('asset') and (root/r['asset']).exists()}
failed_cache={r['sourceUrl']:r for r in previous if r.get('error') and r.get('fetchedAt') and (datetime.now(timezone.utc)-datetime.fromisoformat(r['fetchedAt'].replace('Z','+00:00'))).total_seconds()<86400}
def work(url):
 if url in failed_cache and os.environ.get('RETRY_FAILED_REFERENCES')!='1':return {**failed_cache[url],'products':refs[url]}
 if url in cached:return cached[url]
 result={'sourceUrl':url,'products':refs[url],'rightsStatus':'pending','fidelityAnalysis':'pending','fetchedAt':time.strftime('%Y-%m-%dT%H:%M:%SZ',time.gmtime())}
 try:
  response=subprocess.run(['curl','--fail','--silent','--location','--max-redirs','3','--max-time','20','--max-filesize','15000000','--url',url],capture_output=True,check=True,timeout=25);data=response.stdout
  im=Image.open(io.BytesIO(data));im.verify();im=Image.open(io.BytesIO(data));fmt=im.format.lower();ext={'jpeg':'jpg','png':'png','webp':'webp','avif':'avif'}.get(fmt)
  if not ext:raise ValueError('Unsupported reference type')
  sha=hashlib.sha256(data).hexdigest();asset='prospects/references/'+sha+'.'+ext;(root/asset).write_bytes(data);result.update(asset=asset,sha256=sha,width=im.width,height=im.height,format=fmt,usable=im.width>=256 and im.height>=256)
 except Exception as e:result['error']=str(e)[:180]
 return result
results=[]
with ThreadPoolExecutor(max_workers=10) as pool:
 for f in as_completed([pool.submit(work,url) for url in refs]):
  results.append(f.result())
  if len(results)%100==0:print(len(results),'/',len(refs),'references',flush=True);out.write_text(json.dumps(results,ensure_ascii=False,indent=2))
out.write_text(json.dumps(results,ensure_ascii=False,indent=2));print('Complete',len(results),'downloaded',sum('asset' in r for r in results),flush=True)
