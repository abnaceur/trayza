import sys,json,subprocess
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
sys.path.insert(0,'scripts/prospects');from research import fetch,ROOT
captures=json.load(open('data/prospects-100/menu-page-captures-round8.json'));jobs=[]
for r in captures:
 if r['name'] not in ['Ghee Rice','Chai Terminal Cafe and Restaurant']:continue
 for u in dict.fromkeys(i['url'] for i in r['dom']['images'] if 'Logo' not in i['url'] and 'Logo' not in i['alt']):
  jobs.append((r['name'],r['id'],u))
def work(job):
 name,ident,u=job
 try:
  meta,d=fetch(u,ROOT/ident);dest=meta['asset']+'.ocr';subprocess.run(['tesseract',meta['asset'],dest,'--psm','11'],capture_output=True,check=True,timeout=60);return {'name':name,'source':meta,'textFile':dest+'.txt'}
 except Exception as e:return {'name':name,'url':u,'error':str(e)}
with ThreadPoolExecutor(max_workers=4) as pool:out=list(pool.map(work,jobs))
Path('data/prospects-100/image-menu-pages-round8.json').write_text(json.dumps(out,indent=2));print('Pages',len(out),'failures',sum('error' in r for r in out))
