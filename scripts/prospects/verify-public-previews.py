import json,hashlib,datetime
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
from urllib.request import urlopen,Request
root=Path('apps/backend/packages/api/private/hall-assets');out=root/'prospects/demo-export';checks=json.load(open('data/prospects-100/preview-validation.json'));records=[json.loads(p.read_text()) for p in (root/'prospects/records').glob('*.json')]
def work(r):
 result={'id':r['id'],'url':r['previewUrl'],'fingerprint':next(x['fingerprint'] for x in checks if x['id']==r['id']),'passed':False,'at':datetime.datetime.now(datetime.timezone.utc).isoformat()}
 try:
  with urlopen(Request(r['previewUrl'],headers={'User-Agent':'Trayza-Demo-Validation/1.0'}),timeout=30) as response:
   body=response.read();assert response.status==200;assert response.geturl()==r['previewUrl'];assert 'noindex' in response.headers.get('X-Robots-Tag','')
  local=(out/'prospects'/r['id']/'index.html').read_bytes();assert hashlib.sha256(body).digest()==hashlib.sha256(local).digest();result.update(passed=True,httpStatus=200,sha256=hashlib.sha256(body).hexdigest(),scope='Public HTTPS destination; byte-for-byte match with visually validated static export')
 except Exception as e:result['error']=str(e)
 return result
with ThreadPoolExecutor(max_workers=5) as pool:results=list(pool.map(work,records))
Path('data/prospects-100/public-preview-validation.json').write_text(json.dumps(results,indent=2));print('Public previews',len(results),'passed',sum(r['passed'] for r in results));assert all(r['passed'] for r in results)
