import json,sys,re
from pathlib import Path
sys.path.insert(0,'.hall-tools/prospect-python');from bs4 import BeautifulSoup
source=next(r['source'] for r in json.load(open('data/prospects-100/final-gap-pages.json')) if r['name']=='Villa Toscana');s=BeautifulSoup(Path(source['asset']).read_text(),'html.parser');items=[]
for card in s.select('.menu-widget__item-content'):
 n=card.select_one('.menu-widget__item-name');price=card.select_one('.js-price-with-currency');desc=card.select_one('.menu-widget__item-desc');heading=card.find_previous('h2')
 if not n or not price:continue
 items.append({'name':n.get_text(' ',strip=True),'category':heading.get_text(' ',strip=True),'priceFils':round(float(price.get_text(strip=True))*100),'description':desc.get_text(' ',strip=True) if desc else '', 'sourceUrl':source['url'],'imageUrl':None,'extraction':'official-dom-price-attribute'})
assert len(items)==40,len(items)
for name,cat,price,description in [('Gelato trio in Italian brioche','Gelato',45,'A trio of gelato flavours in a warm Italian brioche bun. Source flavours: Langhe hazelnut, Bronte pistachio, vanilla, chocolate, Amalfi lemon and orange.'),('Lemon Sorbet','Sorbet',35,'Per scoop. Lemon sorbet with candied citrus peel.'),('Orange Sorbet','Sorbet',35,'Per scoop. Sicilian orange sorbet with candied orange zest.'),('Additional truffle','Additions',35,'Price per gram.')]:items.append({'name':name,'category':cat,'priceFils':price*100,'description':description,'sourceUrl':source['url'],'imageUrl':None,'extraction':'official-menu-section-price'})
p=Path('data/prospects-100/official-menu-cards.json');rows=json.loads(p.read_text());rows=[r for r in rows if r['name']!='Villa Toscana'];rows.append({'name':'Villa Toscana','sourceUrl':source['url'],'status':'complete','sourceKind':'official-web-menu','items':items,'notes':'All 40 individually priced cards plus gelato, sorbet choices and truffle supplement priced in section headings.'});p.write_text(json.dumps(rows,ensure_ascii=False,indent=2));print('Villa Toscana',len(items))
