import sys,json,re,unicodedata
from pathlib import Path
sys.path.insert(0,'.hall-tools/prospect-python');import pymupdf
source=next(s for s in json.load(open('data/prospects-100/benjarong-menu-pages.json')) if 'drink' in s['url']);d=pymupdf.open(source['asset']);items=[]
for pi in range(2,8):
 lines=[unicodedata.normalize('NFKC',x).strip() for x in d[pi].get_text().splitlines() if x.strip()]
 for j,line in enumerate(lines):
  m=re.search(r'\baed\s*(\d+)\b',line,re.I)
  if not m:continue
  before=line[:m.start()].strip(' ,');name=before or lines[j-1]
  assert re.search('[A-Za-z]',name) and not re.search('[\u0600-\u06ff]',name),name
  cat='Signature cocktails' if pi==2 else 'Mocktails' if pi==3 else 'Spirits — 30 ml' if pi in [4,5,6] else 'Soft drinks, water, coffee and tea'
  if name in ['Tiger, Singapore','Corona, Mexico']:cat='Bottled beer'
  if name in ['Singha, Thailand','Asahi, Japan']:cat='Draught beer'
  if name=='Jinro, Korea':cat='Soju'
  if name=='Chivas Regal Extra':name+=' 13 YO Bourbon Casks'
  items.append({'name':name,'category':cat,'priceFils':int(m[1])*100,'sourceUrl':source['url']+'#page='+str(pi+1),'imageUrl':None,'extraction':'official-pdf-explicit-aed-entry','priceNote':'Includes service charge and tax.'})
assert len(items)==117,len(items)
p=Path('data/prospects-100/official-menu-cards.json');rs=json.loads(p.read_text());r=next(r for r in rs if r['name']=='Benjarong');r['items']=[i for i in r['items'] if '20251124_benjarong_drink' not in i['sourceUrl']]+items;r.update(status='complete',notes='Published food and beverage PDFs fully imported. Embedded dish photos remain flagged for product-specific crop review.');p.write_text(json.dumps(rs,ensure_ascii=False,indent=2));print('Benjarong beverages',len(items),'total',len(r['items']))
