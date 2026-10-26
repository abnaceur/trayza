import json,re
from pathlib import Path
import pymupdf
r=next(r for r in json.load(open('data/prospects-100/research.json')) if r['name']=='Tadka Mania');s=next(s for s in r['sources'] if s['format']=='pdf');doc=pymupdf.open(s['asset']);items=[];unmatched=[]
for pi,p in enumerate(doc):
 spans=[s for b in p.get_text('dict')['blocks'] for l in b.get('lines',[]) for s in l['spans'] if s['text'].strip()]
 prices=[s for s in spans if re.fullmatch(r'\d+(\.\d+)?',s['text'].strip()) and 'Bold' in s['font'] and 10<s['size']<14]
 names=[s for s in spans if re.search('[A-Za-z]',s['text']) and 'Bold' in s['font'] and 10<s['size']<14]
 for price in prices:
  candidates=[n for n in names if abs(n['bbox'][1]-price['bbox'][1])<2 and n['bbox'][2]<price['bbox'][0] and price['bbox'][0]-n['bbox'][0]<400]
  if len(candidates)!=1:unmatched.append({'page':pi+1,'price':price['text'],'candidates':[c['text'] for c in candidates]});continue
  n=candidates[0];name=n['text'].strip()
  # Continue wrapped dish titles only where the next line has no price and shares its x-position.
  for more in names:
   if abs(more['bbox'][0]-n['bbox'][0])<2 and 0<more['bbox'][1]-n['bbox'][1]<20 and not any(abs(v['bbox'][1]-more['bbox'][1])<2 and abs(v['bbox'][0]-price['bbox'][0])<10 for v in prices):name+=' '+more['text'].strip()
  items.append({'name':name,'category':'Menu — page '+str(pi+1),'priceFils':round(float(price['text'])*100),'sourceUrl':s['url']+'#page='+str(pi+1),'imageUrl':None,'extraction':'pdf-font-and-row-alignment','evidence':{'page':pi+1,'nameBounds':n['bbox'],'priceBounds':price['bbox']}})
print('Extracted',len(items),'unmatched',unmatched)
p=Path('data/prospects-100/official-menu-cards.json');rs=json.loads(p.read_text());rs=[x for x in rs if x['name']!=r['name']];rs.append({'name':r['name'],'sourceUrl':s['url'],'status':'partial','sourceKind':'official-pdf-menu','review':'Exact bold name/price rows matched by baseline and column; remaining unmatched rows retained in extraction audit','items':items});p.write_text(json.dumps(rs,ensure_ascii=False,indent=2));Path('data/prospects-100/tadka-extraction-audit.json').write_text(json.dumps({'items':items,'unmatched':unmatched},indent=2))
