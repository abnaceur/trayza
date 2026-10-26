import json,re,sys
from pathlib import Path
sys.path.insert(0,'.hall-tools/prospect-python');from bs4 import BeautifulSoup
asset=Path('apps/backend/packages/api/private/hall-assets/prospects/research/raclette-brasserie-and-cafe/bestbites-rendered.html');s=BeautifulSoup(asset.read_text(),'html.parser');state=json.loads(s.find('script',id='__NEXT_DATA__').string)['props']['pageProps'];lookup={}
for c in state['info'].get('menuItemGroupsNew',{}).values():
 for ident,i in c.get('menuItems',{}).items():lookup[ident]=(c,i)
p=Path('data/prospects-100/official-menu-cards.json');rows=json.loads(p.read_text());r=next(r for r in rows if r['name']=='Raclette Brasserie and Cafe');key=lambda n:' '.join(n.casefold().split());seen={(key(i['name']),i['priceFils']) for i in r['items']};added=[]
for card in s.select('button.menuItem[idtrack]'):
 c,i=lookup[card['id']];name=card['idtrack'].strip();prices=re.findall(r'DHS\s*(\d+(?:\.\d{2})?)',card.get_text(' ',strip=True));assert len(prices)<=1;price=round(float(prices[0])*100) if prices else None
 if (key(name),price) in seen:continue
 desc=card.select_one('.itemDesc');image=i.get('image');image=None if image and 'defaultPic' in image else image
 item={'name':name,'category':'Best Bites / '+(c.get('menuTitle_english') or c.get('menuTitle') or 'Selection'),'priceFils':price,'description':desc.get_text(' ',strip=True) if desc else '', 'sourceUrl':'https://menu.raclette.ae/raclette/menu/bestbites','imageUrl':image,'sourceItemId':card['id'],'extraction':'reviewed-rendered-official-bestbites','priceNote':'Published Best Bites menu. Includes VAT. Confirm availability.'};r['items'].append(item);seen.add((key(name),price));added.append(name)
r.update(status='complete',notes='Available food, beverage, children and Best Bites menu items imported. Broken Best Bites link corrected to the public route; additional menu entries recovered. Unpriced set-menu inclusions remain flagged.',supplementaryAudit={'url':'https://menu.raclette.ae/raclette/menu/bestbites','asset':str(asset),'displayedCards':len(s.select('button.menuItem[idtrack]')),'additionalItems':added});p.write_text(json.dumps(rows,ensure_ascii=False,indent=2));print('Raclette',len(r['items']),'added',added)
