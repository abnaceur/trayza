import json,re,sys
from pathlib import Path
sys.path.insert(0,'.hall-tools/prospect-python')
from bs4 import BeautifulSoup
sources=json.load(open('data/prospects-100/raclette-menu-pages.json'));items=[];audits=[]
for source in sources:
 if 'asset' not in source:continue
 soup=BeautifulSoup(Path(source['asset']).read_text(),'html.parser');state=json.loads(soup.find('script',id='__NEXT_DATA__').string)['props']['pageProps'];info=state.get('info',{});lookup={}
 for category in info.get('menuItemGroupsNew',{}).values():
  for ident,item in category.get('menuItems',{}).items():lookup[ident]=(category,item)
 count=0
 for card in soup.select('button.menuItem[idtrack]'):
  ident=card['id'];pair=lookup.get(ident)
  if not pair:raise ValueError('Unknown displayed item '+ident)
  category,item=pair;title=card['idtrack'];p=re.findall(r'DHS\s*(\d+(?:\.\d{2})?)',card.get_text(' ',strip=True));assert len(p)<=1,(title,p)
  price=round(float(p[0])*100) if p else None;desc=card.select_one('.itemDesc');img=card.find('img');image=item.get('image') or (img.get('src') if img else None)
  if image and 'defaultPic' in image:image=None
  items.append({'name':title,'category':source['name']+' / '+(category.get('menuTitle_english') or category.get('menuTitle') or 'Selection'),'priceFils':price if price else None,'description':desc.get_text(' ',strip=True) if desc else '', 'priceNote':'Published set-menu selection; individual price not supplied.' if not price else 'Includes VAT. Availability follows the restaurant menu schedule.', 'sourceUrl':source['url'],'sourceItemId':ident,'imageUrl':image,'extraction':'rendered-official-menu-with-public-state','optionsRequireReview':bool(item.get('options'))});count+=1
 audits.append({'section':source['name'],'items':count,'url':source['url']})
items=list({(i['name'],i['category'],i['priceFils']):i for i in items}.values());assert len(items)>200,len(items)
out=json.load(open('data/prospects-100/official-menu-cards.json'));out=[r for r in out if r['name']!='Raclette Brasserie and Cafe'];out.append({'name':'Raclette Brasserie and Cafe','sourceUrl':'https://menu.raclette.ae/raclette','sourceKind':'official-menu-platform','status':'partial','items':items,'audit':audits,'notes':'Best Bites destination is broken; set-menu inclusions without individual prices require restaurant confirmation.'});Path('data/prospects-100/official-menu-cards.json').write_text(json.dumps(out,ensure_ascii=False,indent=2));print(len(items),audits)
