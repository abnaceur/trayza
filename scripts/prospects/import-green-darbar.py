"""Extract every published tab, including initially hidden menu categories."""
import sys,json,re
from pathlib import Path
sys.path.insert(0,'.hall-tools/prospect-python')
from bs4 import BeautifulSoup
s=BeautifulSoup(Path('apps/backend/packages/api/private/hall-assets/prospects/research/green-darbar-restaurant-sweets/menu-review/source.html').read_text(),'html.parser')
url='https://greendarbar.ae/menu-green-darbar-restaurant-sweets/'
items=[]
for tab in s.select('[role=tabpanel]'):
 category=s.find(id=tab['aria-labelledby']).get_text(' ',strip=True)
 for h in tab.select('h3'):
  p=h.parent
  while p and len(p.select('h3'))==1 and not re.search(r'Dhs\.\s*\d',p.get_text(' ',strip=True)):p=p.parent
  if not p or len(p.select('h3'))!=1:continue
  price=re.search(r'Dhs\.\s*(\d+(?:\.\d+)?)',p.get_text(' ',strip=True))
  if not price:continue
  card=p.parent;desc=card.find('p');img=card.find('img')
  items.append({'name':h.get_text(' ',strip=True),'category':category,'priceFils':round(float(price[1])*100),'description':desc.get_text(' ',strip=True) if desc else '', 'sourceUrl':url,'imageUrl':img.get('src') if img else None,'extraction':'official-menu-tab'})
assert len(items)==56,len(items)
out=json.loads(Path('data/prospects-100/official-menu-cards.json').read_text());out=[r for r in out if r['name']!='Green Darbar Restaurant & Sweets'];out.append({'name':'Green Darbar Restaurant & Sweets','sourceUrl':url,'sourceKind':'official-menu-tabs','status':'complete','items':items});Path('data/prospects-100/official-menu-cards.json').write_text(json.dumps(out,ensure_ascii=False,indent=2));print('Green Darbar',len(items))
