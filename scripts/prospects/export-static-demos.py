"""Export read-only demonstrations from the existing UI, excluding private records and source archives."""
import sys,json,hashlib,re,shutil,os
from pathlib import Path
from urllib.request import urlopen
from urllib.parse import urljoin,urlparse
from concurrent.futures import ThreadPoolExecutor
sys.path.insert(0,'.hall-tools/prospect-python');from bs4 import BeautifulSoup
root=Path('apps/backend/packages/api/private/hall-assets').resolve();out=root/'prospects/demo-export';out.mkdir(exist_ok=True);origin=os.getenv('DEMO_RENDER_ORIGIN','http://127.0.0.1:3100');records=[json.loads(p.read_text()) for p in (root/'prospects/records').glob('*.json')];assert len(records)==100
static={}
(out/'prospects/static').mkdir(parents=True,exist_ok=True)
def fetch(url):
 with urlopen(url,timeout=90) as response:return response.read()
def save_asset(asset,dest):
 source=(root/asset).resolve();assert source.is_relative_to(root) and source.is_file();target=out/dest.lstrip('/');target.parent.mkdir(parents=True,exist_ok=True)
 if target.exists() and target.stat().st_size==source.stat().st_size and target.stat().st_ino==source.stat().st_ino:return
 if target.exists():target.unlink()
 try:os.link(source,target)
 except OSError:shutil.copyfile(source,target)
# Shared styles are downloaded once and rewritten to local immutable dependencies.
first=BeautifulSoup(fetch(origin+'/prospects'),'html.parser')
for link in first.select('link[rel="stylesheet"]'):
 url=urljoin(origin,link['href']);css=fetch(url).decode()
 def dependency(m):
  u=m[1].strip('"\'');
  if u.startswith('data:'):return m[0]
  raw=fetch(urljoin(url,u));suffix=Path(urlparse(u).path).suffix or '.bin';name=hashlib.sha256(raw).hexdigest()+suffix;path='/prospects/static/'+name;(out/'prospects/static').mkdir(parents=True,exist_ok=True);(out/path.lstrip('/')).write_bytes(raw);return 'url("'+path+'")'
 css=re.sub(r'url\(([^)]+)\)',dependency,css);name=hashlib.sha256(css.encode()).hexdigest()+'.css';path='/prospects/static/'+name;(out/path.lstrip('/')).write_text(css);static[link['href']]=path

def page(r):
 route='/prospects'+('/'+r['id'] if r else '');s=BeautifulSoup(fetch(origin+route),'html.parser')
 for el in s.select('script,nextjs-portal,link[rel="preload"],link[rel="modulepreload"],link[rel="prefetch"]'):el.decompose()
 for el in s.select('link[rel="stylesheet"]'):
  assert el['href'] in static,el['href'];el['href']=static[el['href']]
 for meta in s.select('meta[name="robots"]'):meta.decompose()
 meta=s.new_tag('meta');meta['name']='robots';meta['content']='noindex, nofollow, noarchive';s.head.append(meta)
 if r:
  assert s.select_one('[data-prospect-id]')['data-prospect-id']==r['id'];assert len(s.select('article'))==len(r['products'])
  replacements={}
  for p in r['products']:
   if p.get('image',{}).get('status')!='draft-original':continue
   for index,v in enumerate(p['image']['variants']):
    old=f"{route}/images/{p['id']}/{index}";new=old+'.webp';save_asset(v['asset'],new);replacements[old]=new
  for design,q in r.get('qr',{}).items():
   for fmt,ext in [('png','png'),('svg','svg'),('a6Pdf','pdf'),('a5Pdf','pdf'),('sharing','png')]:
    old=f'{route}/assets/{design}/{fmt}';new=old+'.'+ext
    if q.get(fmt):save_asset(q[fmt],new);replacements[old]=new
  for el in s.select('[src],[srcset],[href]'):
   for attr in ['src','href']:
    if el.get(attr) in replacements:el[attr]=replacements[el[attr]]
   if el.get('srcset'):
    el['srcset']=', '.join(' '.join([replacements.get(part.split()[0],part.split()[0]),*part.split()[1:]]) for part in el['srcset'].split(','))
 target=out/route.lstrip('/')/'index.html';target.parent.mkdir(parents=True,exist_ok=True);target.write_text(str(s));return {'id':r['id'] if r else 'collection','products':len(r['products']) if r else len(records),'bytes':target.stat().st_size}
selected=os.getenv("DEMO_EXPORT_IDS","").split(",")
selected=[r for r in records if not selected[0] or r["id"] in selected]
results=[]
with ThreadPoolExecutor(max_workers=3) as pool:
 for result in pool.map(page,[None]+selected):results.append(result);print(len(results),'/',101,result['id'],flush=True)
Path('data/prospects-100/static-export.json').write_text(json.dumps({'directory':str(out),'pages':results,'scriptsIncluded':False,'orderingEnabled':False},indent=2))
