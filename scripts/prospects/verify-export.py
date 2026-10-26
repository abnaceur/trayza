import json,sys,hashlib,os
from pathlib import Path
sys.path.insert(0,'.hall-tools/prospect-python');from bs4 import BeautifulSoup
root=Path('apps/backend/packages/api/private/hall-assets').resolve();out=root/'prospects/demo-export';results=[]
for f in sorted((root/'prospects/records').glob('*.json')):
 r=json.loads(f.read_text());base='/prospects/'+r['id'];s=BeautifulSoup((out/(base+'/index.html').lstrip('/')).read_text(),'html.parser');errors=[]
 if len(s.select('article'))!=len(r['products']):errors.append('Product count mismatch')
 if sorted(h.get_text() for h in s.select('article h3'))!=sorted(p['name'] for p in r['products']):errors.append('Product name mismatch')
 if s.select('script'):errors.append('Script in static demo')
 assets=0
 for p in r['products']:
  for i,v in enumerate(p['image'].get('variants',[])):
   target=out/(base+'/images/'+p['id']+'/'+str(i)+'.webp').lstrip('/');source=root/v['asset'];assert target.is_file(),target
   assert hashlib.sha256(target.read_bytes()).digest()==hashlib.sha256(source.read_bytes()).digest();assets+=1
 for design,q in r['qr'].items():
  for fmt,ext in [('png','png'),('svg','svg'),('a6Pdf','pdf'),('a5Pdf','pdf'),('sharing','png')]:
   target=out/(base+'/assets/'+design+'/'+fmt+'.'+ext).lstrip('/');source=root/q[fmt]
   if target.exists() and not os.path.samefile(target,source):target.unlink()
   if not target.exists():target.parent.mkdir(parents=True,exist_ok=True);os.link(source,target)
   assets+=1
 results.append({'id':r['id'],'products':len(r['products']),'assetsVerified':assets,'errors':errors})
Path('data/prospects-100/export-validation.json').write_text(json.dumps(results,indent=2));print('Pages',len(results),'assets',sum(r['assetsVerified'] for r in results),'errors',[(r['id'],r['errors']) for r in results if r['errors']]);assert not any(r['errors'] for r in results)
