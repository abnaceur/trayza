import json,re,sys
from pathlib import Path
from urllib.parse import urljoin
sys.path.insert(0,'.hall-tools/prospect-python');from bs4 import BeautifulSoup
root=Path('apps/backend/packages/api/private/hall-assets/prospects/research');p=Path('data/prospects-100/official-menu-cards.json');rows=json.loads(p.read_text());audit=[]
s=BeautifulSoup((root/'cacti-restaurant/menu-review/source.html').read_text(),'html.parser');menu=s.select_one('#menu');items=[];category='Menu'
for el in menu.find_all(['h3','h4']):
 if el.name=='h3':category=el.get_text(' ',strip=True);continue
 box=el.parent.parent.parent;price=box.find(string=re.compile(r'^AED\s*\d'))
 assert price,el
 image=box.parent.find('img');description=box.find('p');items.append({'name':el.get_text(' ',strip=True),'category':category,'priceFils':round(float(re.search(r'AED\s*([\d.]+)',price)[1])*100),'description':description.get_text(' ',strip=True) if description else '', 'imageUrl':image.get('src') if image else None,'sourceUrl':'https://cactirestaurant.ae/','extraction':'official-menu-dom-card'})
assert len(items)==99,len(items);rows=[r for r in rows if r['name']!='Cacti Restaurant'];rows.append({'name':'Cacti Restaurant','sourceUrl':'https://cactirestaurant.ae/','status':'complete','sourceKind':'official-web-menu','items':items,'review':'All 99 source cards across 13 categories in the official menu section; original card photos and descriptions retained.'});audit.append({'name':'Cacti Restaurant','items':len(items),'photos':sum(bool(i['imageUrl']) for i in items)})
source=json.load(open('data/prospects-100/manpasand-shop-audit.json'));s=BeautifulSoup(Path(source['asset']).read_text(),'html.parser');items=[];seen=set()
for card in s.select('article'):
 h=card.select_one('h3 a');price=card.select_one('.product-foot strong')
 if not h or not price:continue
 priceMatch=re.search(r'AED\s*([\d.]+)',price.get_text());assert priceMatch
 link=h.get('href');category=card.select_one('.product-category');description=card.find('p');im=card.find('img')
 if link in seen:continue
 seen.add(link);items.append({'name':h.get_text(' ',strip=True),'category':category.get_text(' ',strip=True) if category else 'Menu','priceFils':round(float(priceMatch[1])*100),'description':description.get_text(' ',strip=True).replace('\\n',' ') if description else '', 'imageUrl':urljoin(source['url'],im['src']) if im and im.get('src') else None,'sourceUrl':link,'extraction':'official-shop-product-card'})
assert len(items)>=220,len(items);rows=[r for r in rows if r['name']!='Manpasand Kitchen'];rows.append({'name':'Manpasand Kitchen','sourceUrl':source['url'],'status':'complete','sourceKind':'official-web-menu','items':items,'review':'All unique published priced product cards on official shop; repeated deal cards deduplicated by product URL. No pagination links in snapshot.'});audit.append({'name':'Manpasand Kitchen','items':len(items),'photos':sum(bool(i['imageUrl']) for i in items)})
p.write_text(json.dumps(rows,ensure_ascii=False,indent=2));Path('data/prospects-100/complete-web-menu-audit.json').write_text(json.dumps(audit,indent=2));print(audit)
