import json,re,sys
from pathlib import Path
sys.path.insert(0,'scripts/prospects');from research import BeautifulSoup
s=BeautifulSoup(Path('apps/backend/packages/api/private/hall-assets/prospects/research/hakkasan/menu-review/source.html').read_text(),'html.parser');items=[]
def price(t):
 t=t.strip().replace(',','');return round(float(t)*100) if re.fullmatch(r'\d+(\.\d{1,2})?',t) else None
for h in s.select('.item-title'):
 card=h.find_parent(class_='menu-item');section=h.find_parent(class_='menu-section');sub=h.find_parent(class_='menu-subsection');title=section.select_one('.menu-section-title') if section else None;subt=sub.select_one('.menu-subsection-title') if sub else None;name=h.get_text(' ',strip=True);desc=card.select_one('.item-description');prices=[price(p.get_text(' ',strip=True)) for p in card.select('.item-choices .item-price')];prices=[p for p in prices if p is not None];options=[]
 for a in card.select('.item-addition'):
  label=a.select_one('.item-addition-name');v=a.select_one('span');value=price(v.get_text()) if v else None
  if label and value is not None:options.append({'name':label.get_text(' ',strip=True),'priceFils':value})
 if not prices and options:prices=[o['priceFils'] for o in options]
 if not name:continue
 items.append({'name':name,'description':desc.get_text(' ',strip=True) if desc else '', 'category':' / '.join(x.get_text(' ',strip=True) for x in [title,subt] if x) or 'Menu','priceFils':min(prices) if prices else None,'priceOptions':options,'optionsRequireReview':bool(options) or len(prices)>1,'priceNote':'Published menu price; consult the restaurant for sizes and set-menu inclusions','sourceUrl':'https://hakkasangroup.com/venues/hakkasan-abu-dhabi/menu/#'+(section.get('id','') if section else ''),'imageUrl':None,'extraction':'official-menu-dom'})
p=Path('data/prospects-100/official-menu-cards.json');rs=json.loads(p.read_text());rs=[r for r in rs if r['name']!='Hakkasan'];rs.append({'name':'Hakkasan','sourceUrl':'https://hakkasangroup.com/venues/hakkasan-abu-dhabi/menu/','status':'complete','sourceKind':'official-web-menu','review':'All item-title cards across published menu sections; exact numeric prices and named additions retained; absent individual prices remain null','items':items});p.write_text(json.dumps(rs,ensure_ascii=False,indent=2));print(len(items),'products',sum(i['priceFils'] is None for i in items),'unpriced')
