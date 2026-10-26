import sys,json,re
from pathlib import Path
sys.path.insert(0,'.hall-tools/prospect-python')
from bs4 import BeautifulSoup
s=BeautifulSoup(Path('apps/backend/packages/api/private/hall-assets/prospects/research/hunter-and-barrel/menu-review/source.html').read_text(),'html.parser')
url='https://hunterandbarrel.ae/menus/hunter-barrel-menu/'
items=[]
for card in s.select('.elementor-price-list-item'):
 name=card.select_one('.elementor-price-list-title').get_text(' ',strip=True);p=card.select_one('.elementor-price-list-price');price=p.get_text(' ',strip=True) if p else '';h=card.find_previous(['h2','h3','h4','h5','h6']);category=h.get_text(' ',strip=True);d=card.select_one('.elementor-price-list-description')
 if not price:assert category=='FEAST FOR TWO - 490';continue
 assert re.fullmatch(r'\d+',price),price
 items.append({'name':name,'category':category,'priceFils':int(price)*100,'description':d.get_text(' ',strip=True) if d else '', 'sourceUrl':url,'imageUrl':None,'extraction':'official-price-list'})
items.append({'name':'Feast for two','category':'Sharing','priceFils':49000,'description':'Charcoal roasted chicken skewer, 300g Wagyu rump and lamb cutlets. Served with chunky chips, house salad and your choice of house sauce.','sourceUrl':url,'imageUrl':None,'extraction':'reviewed-official-set-menu'})
assert len(items)==90,len(items)
out=json.loads(Path('data/prospects-100/official-menu-cards.json').read_text());out=[r for r in out if r['name']!='Hunter and Barrel'];out.append({'name':'Hunter and Barrel','sourceUrl':url,'sourceKind':'official-menu-cards','status':'partial','items':items,'notes':'Shared UAE a-la-carte menu linked from Yas Bay. Separate beverages and seasonal menus pending.'});Path('data/prospects-100/official-menu-cards.json').write_text(json.dumps(out,ensure_ascii=False,indent=2));print('Hunter and Barrel',len(items))
