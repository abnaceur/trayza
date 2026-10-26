import json,sys,re
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
sys.path.insert(0,'scripts/prospects');from research import fetch,ROOT
records=json.load(open('data/prospects-100/research.json'))
extra={'Erth Restaurant':['https://erthtable.com/uploads/274f3eedae81720b7721e235c5b7614e.pdf','https://erthtable.com/uploads/5f4d722bcabb63a6ddfa661357bd577d.pdf'],'Hanar Restaurant':['https://hanar.ae/downloads/hanar-menu.pdf'],'Byblos Sur Mer':['https://abudhabi.intercontinental.com/uploads/abudhabi/Dine/Byblos_Sur_Mer/Byblos%20Sur%20Mer%20Menu_Feb_2024.pdf']}
def work(r):
 urls=extra.get(r['name'],[]).copy();directory=ROOT/r['id'];result=[]
 cap=directory/'menu-review/result.json'
 if cap.exists():
  c=json.loads(cap.read_text());dom=c.get('dom',{})
  urls.extend(a['url'] for a in dom.get('links',[]) if re.search(r'\.pdf(?:$|\?)',a['url'],re.I))
  urls.extend(a['url'] for a in dom.get('images',[]) if re.search(r'menu',a['url']+' '+a['alt'],re.I) and not re.search(r'logo|icon',a['url'],re.I))
 urls.extend(a['url'] for a in r['menuSources'] if re.search(r'\.(pdf|png|jpeg|jpg)(?:$|\?)',a['url'],re.I))
 old={s['url'] for s in r['sources']}
 for url in dict.fromkeys(urls):
  if url in old:continue
  try:
   meta,data=fetch(url,directory)
   if not data.startswith((b'%PDF',b'\xff\xd8',b'\x89PNG',b'RIFF')):continue
   if meta['format']!='pdf':
    ext='png' if data.startswith(b'\x89PNG') else 'jpg' if data.startswith(b'\xff\xd8') else 'webp';p=Path(meta['asset']);n=p.with_suffix('.'+ext);p.rename(n);meta['asset']=str(n);meta['format']='image'
   meta['restaurant']=r['name'];meta['id']=r['id'];meta['status']='branch-and-content-review-required';result.append(meta)
  except Exception as e:result.append({'restaurant':r['name'],'id':r['id'],'url':url,'error':str(e)[:120]})
 print(r['name'],len(result),'additional assets',flush=True);return result
all=[]
with ThreadPoolExecutor(max_workers=5) as pool:
 for res in pool.map(work,records):all.extend(res)
Path('data/prospects-100/additional-menu-assets.json').write_text(json.dumps(all,ensure_ascii=False,indent=2))
