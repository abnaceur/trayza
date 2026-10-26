"""Extract source documents to reviewable text. OCR results are never auto-published."""
import json,subprocess,os
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
import pymupdf
root=Path('apps/backend/packages/api/private/hall-assets/prospects/research')
records=json.load(open('data/prospects-100/research.json'));report=[]
def extract(r):
 out=[]
 for s in r['sources']:
  if s.get('format')!='pdf':continue
  path=Path(s['asset']);target=path.with_suffix('.extracted.json')
  if target.exists():out.append(json.loads(target.read_text()));continue
  doc=pymupdf.open(path);pages=[]
  for i,p in enumerate(doc):
   text=p.get_text();method='pdf-text'
   if len(text.strip())<50:
    png=path.with_name(path.stem+f'-page-{i+1}.png');p.get_pixmap(matrix=pymupdf.Matrix(2,2)).save(png)
    cmd=subprocess.run(['tesseract',str(png),'stdout','-l','eng','--psm','11'],capture_output=True,text=True,timeout=120,env={**os.environ,'OMP_THREAD_LIMIT':'1'});text=cmd.stdout;method='ocr-review-required'
   pages.append({'page':i+1,'text':text,'method':method,'links':[l.get('uri') for l in p.get_links() if l.get('uri')]})
  result={'restaurant':r['name'],'sourceUrl':s['url'],'sourceSha256':s['sha256'],'asset':str(path),'pages':pages};target.write_text(json.dumps(result,ensure_ascii=False,indent=2));out.append(result)
  print(r['name'],len(pages),'pages extracted',flush=True)
 return out
with ThreadPoolExecutor(max_workers=4) as pool:
 for results in pool.map(extract,records):report.extend(results)
Path('data/prospects-100/document-extractions.json').write_text(json.dumps(report,ensure_ascii=False,indent=2))
