import json,sys,re
from pathlib import Path
sys.path.insert(0,'.hall-tools/prospect-python');from bs4 import BeautifulSoup
p=Path('data/prospects-100/official-menu-cards.json');rs=json.loads(p.read_text());r=next(r for r in rs if r['name']=='Hunter and Barrel');items=[i for i in r['items'] if i['sourceUrl']=='https://hunterandbarrel.ae/menus/hunter-barrel-menu/'];sources=[x['source'] for x in json.load(open('data/prospects-100/final-gap-pages.json')) if x['name']=='Hunter and Barrel']+json.load(open('data/prospects-100/hunter-extra-pages.json'))
for src in sources:
 assert src.get('asset'),src
 if src['url']=='https://hunterandbarrel.ae/wine/':continue # Wine entries already captured from the comprehensive beverage page.
 s=BeautifulSoup(Path(src['asset']).read_text(),'html.parser');url=src['url'];business='business-lunch' in url;sail='sail-thru' in url;groups={}
 for c in s.select('.elementor-price-list-item'):
  n=c.select_one('.elementor-price-list-title');pr=c.select_one('.elementor-price-list-price');desc=c.select_one('.elementor-price-list-description');name=n.get_text(' ',strip=True);price=pr.get_text(strip=True) if pr else '';description=desc.get_text(' ',strip=True) if desc else '';h=c.find_previous(['h2','h3','h4','h5','h6']);category=h.get_text(' ',strip=True) if h else 'Menu'
  if business or sail:groups.setdefault(category,[]).append(name+(' — '+description if description else ''));continue
  assert not price or re.fullmatch(r'\d+',price),price
  items.append({'name':name,'category':category,'priceFils':int(price)*100 if price else None,'description':description,'priceNote':'' if price else 'The restaurant publishes this item without a price. Confirm directly with the restaurant.','sourceUrl':url,'imageUrl':None,'extraction':'official-menu-card'})
 for table in s.select('table'):
  h=table.find_previous(['h2','h3','h4','h5','h6']);category=h.get_text(' ',strip=True) if h else 'Wine';sub=''
  for tr in table.select('tr'):
   th=tr.find('th')
   if th:sub=th.get_text(' ',strip=True);continue
   cells=tr.select('td')
   if not cells:continue
   assert len(cells)==2,len(cells);name=cells[0].get_text(' ',strip=True);desc=cells[1].get_text(' ',strip=True)
   items.append({'name':name+' — '+desc.split('|')[0].strip(),'category':category+(' / '+sub if sub not in ['','LABEL'] else ''),'priceFils':None,'description':desc,'priceNote':'The restaurant publishes this wine without a price. Confirm serving and price directly.','sourceUrl':url,'imageUrl':None,'extraction':'official-wine-table'})
 if business:items.append({'name':'Business lunch — two courses and soft drink','category':'Business lunch','priceFils':8900,'description':'Published main-course choices: '+'; '.join(v for g in groups.values() for v in g),'sourceUrl':url,'imageUrl':None,'extraction':'official-set-menu-header','priceNote':'AED 89 per person; set-menu conditions apply.'})
 if sail:
  for title,choices in groups.items():
   m=re.search(r'(\d+)\s*AED',title);assert m,title;items.append({'name':title.split(' - ')[0].title(),'category':'Yas Bay Sail Thru','priceFils':int(m[1])*100,'description':'; '.join(choices),'sourceUrl':url,'imageUrl':None,'extraction':'official-package-header','priceNote':'Onboard delivery package; confirm current availability.'})
# Responsive copies and duplicate menu pages do not create extra products. Keep distinct wine serving categories.
unique={}
for i in items:
 key=(i['name'].casefold(),i['category'].casefold())
 unique.setdefault(key,i)
r.update(items=list(unique.values()),status='complete',notes='Published a-la-carte, drinks, wine, steak, burger, business lunch and Yas Bay Sail Thru entries imported. Many beverage prices are absent in the source and explicitly flagged; seafood page adds no separate item list.');p.write_text(json.dumps(rs,ensure_ascii=False,indent=2));print('Hunter & Barrel',len(r['items']),'unpriced',sum(i['priceFils'] is None for i in r['items']))
