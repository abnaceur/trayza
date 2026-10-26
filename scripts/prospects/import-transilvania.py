import sys,json,re
from pathlib import Path
sys.path.insert(0,'.hall-tools/prospect-python');from bs4 import BeautifulSoup
s=BeautifulSoup(Path('apps/backend/packages/api/private/hall-assets/prospects/research/transilvania-cafe/full-menu/source.html').read_text(),'html.parser');items=[]
for card in s.select('.mn-c'):
 heading=card.find_previous('h2');category=heading.get_text(' ',strip=True) if heading else 'Menu'
 if 'Sheesha' in category:continue
 name=card.select_one('.mn-cn').get_text(' ',strip=True);p=card.select_one('.mn-cp');opts=[]
 for v in card.select('.mn-sp'):
  m=re.fullmatch(r'(.+?)\s+AED\s+(\d+)',v.get_text(' ',strip=True));assert m;opts.append({'name':m[1],'priceFils':int(m[2])*100})
 if p:m=re.search(r'AED\s*(\d+)',p.get_text());assert m;price=int(m[1])*100
 else:assert opts;price=min(o['priceFils'] for o in opts)
 im=card.find('img');items.append({'name':name,'category':category,'priceFils':price,'priceOptions':opts,'optionsRequireReview':bool(opts),'sourceUrl':'https://transilvaniacafe.com/menu/','imageUrl':im['src'] if im else None,'extraction':'official-menu-html-card'})
assert len(items)>60,len(items)
p=Path('data/prospects-100/official-menu-cards.json');rows=json.loads(p.read_text());rows=[r for r in rows if r['name']!='Transilvania Cafe'];rows.append({'name':'Transilvania Cafe','sourceUrl':'https://transilvaniacafe.com/menu/','status':'complete','sourceKind':'official-web-menu','items':items,'notes':'All published food and beverage entries and size prices. Non-food smoking section excluded.'});p.write_text(json.dumps(rows,ensure_ascii=False,indent=2));print('Transilvania',len(items),'photos',sum(bool(i['imageUrl']) for i in items))
