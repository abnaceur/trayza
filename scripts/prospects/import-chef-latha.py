import json,re,sys
from pathlib import Path
sys.path.insert(0,'.hall-tools/prospect-python');from bs4 import BeautifulSoup
s=BeautifulSoup(Path('apps/backend/packages/api/private/hall-assets/prospects/research/chef-latha-s-kitchen/menu-review/source.html').read_text(),'html.parser');items=[]
for section in s.select('.menu-wrap'):
 category=section.select_one('.heading-menu h3').get_text(' ',strip=True)
 for card in section.select('.menus'):
  name=card.select_one('h3').get_text(' ',strip=True);price=card.select_one('.price').get_text(' ',strip=True);desc=card.find('p');numeric=bool(re.fullmatch(r'\d+\.\d{2}',price));assert numeric or price=='As per Size'
  items.append({'name':name,'category':category,'priceFils':round(float(price)*100) if numeric else None,'priceNote':'' if numeric else 'Price depends on size; confirm with the restaurant.','description':desc.get_text(' ',strip=True) if desc else '', 'sourceUrl':'https://cheflathaskitchen.com/menu.html','imageUrl':None,'extraction':'official-menu-dom'})
assert len(items)==35,len(items)
out=json.load(open('data/prospects-100/official-menu-cards.json'));out=[r for r in out if r['name']!="Chef Latha's Kitchen"];out.append({'name':"Chef Latha's Kitchen",'sourceUrl':'https://cheflathaskitchen.com/menu.html','sourceKind':'official-menu-cards','status':'partial','items':items,'notes':'Website menu imported; full PDF and size-based seafood prices require review.'});Path('data/prospects-100/official-menu-cards.json').write_text(json.dumps(out,ensure_ascii=False,indent=2));print('Chef Latha',len(items))
