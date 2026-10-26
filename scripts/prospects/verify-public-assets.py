import json,hashlib,datetime
from pathlib import Path
from urllib.request import urlopen
from concurrent.futures import ThreadPoolExecutor
root=Path('apps/backend/packages/api/private/hall-assets');records=[json.loads(p.read_text()) for p in (root/'prospects/records').glob('*.json')];jobs=[]
for r in records:
 for design,q in r['qr'].items():
  for fmt,ext,mime in [('png','png','image/png'),('svg','svg','image/svg+xml'),('a6Pdf','pdf','application/pdf'),('a5Pdf','pdf','application/pdf'),('sharing','png','image/png')]:jobs.append((r['previewUrl']+'/assets/'+design+'/'+fmt+'.'+ext,root/q[fmt],mime))
def work(job):
 url,asset,mime=job;result={'url':url,'passed':False}
 try:
  with urlopen(url,timeout=30) as response:
   assert response.status==200;assert response.headers.get('Content-Type','').split(';')[0]==mime;body=response.read()
  assert hashlib.sha256(body).digest()==hashlib.sha256(asset.read_bytes()).digest();result.update(passed=True,bytes=len(body))
 except Exception as e:result['error']=str(e)
 return result
with ThreadPoolExecutor(max_workers=6) as pool:results=list(pool.map(work,jobs))
failed=[r for r in results if not r['passed']];Path('data/prospects-100/public-asset-validation.json').write_text(json.dumps({'at':datetime.datetime.now(datetime.timezone.utc).isoformat(),'checked':len(results),'passed':len(results)-len(failed),'failed':failed},indent=2));print('Public assets',len(results),'failed',len(failed));assert not failed
