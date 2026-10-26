import sys,json,re
from pathlib import Path
sys.path.insert(0,'.hall-tools/prospect-python')
from bs4 import BeautifulSoup
s=BeautifulSoup(Path('apps/backend/packages/api/private/hall-assets/prospects/research/mika/menu-review/source.html').read_text(),'html.parser')
items=[]
for card in s.select('.menu-text-wrap'):
 if not card.select_one('.menu-title') or not card.select_one('.menu-price'):continue
 name=card.select_one('.menu-title').get_text(' ',strip=True);price=card.select_one('.menu-price').get_text(' ',strip=True);desc=card.select_one('.menu-description');tab=card.find_parent(id=re.compile('menutab'))
 link=s.find('a',href='#'+tab['id']) if tab else None
 assert re.fullmatch(r'\d+(?:/100g)?',price),price
 items.append({'name':name,'category':link.get_text(' ',strip=True).title() if link else 'Menu','priceFils':int(price.split('/')[0])*100,'priceNote':'Per 100g; total depends on weight.' if '/100g' in price else '', 'optionsRequireReview':'/100g' in price,'description':desc.get_text(' ',strip=True) if desc else '', 'sourceUrl':'https://mika.ae/menu/','imageUrl':None,'extraction':'official-menu-cards'})
items=list({(i['name'],i['category']):i for i in items}.values());assert len(items)==45,len(items)
out=json.loads(Path('data/prospects-100/official-menu-cards.json').read_text());out=[r for r in out if r['name']!='Mika'];out.append({'name':'Mika','sourceUrl':'https://mika.ae/menu/','sourceKind':'official-menu-cards','status':'complete','items':items});Path('data/prospects-100/official-menu-cards.json').write_text(json.dumps(out,ensure_ascii=False,indent=2));print('Mika',len(items))
