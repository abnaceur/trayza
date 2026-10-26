"""Source-specific adapters for inspected public menus, preserving prices and provenance."""
import json,re,sys
from pathlib import Path
from urllib.parse import urljoin
import pymupdf
sys.path.insert(0,'scripts/prospects');from research import BeautifulSoup
outpath=Path('data/prospects-100/official-menu-cards.json');existing=json.loads(outpath.read_text());out={r['name']:r for r in existing}
for r in json.load(open('data/prospects-100/rendered-menu-candidates.json')):
 if r['name'] in ['Bab Al Fkamah','Kanhas Veg Restaurant','Manpasand Kitchen','Fiamma Restaurant and Grills']:
  out[r['name']]={**r,'review':'Individual product/price cards inspected in official rendered menu','status':'partial','sourceKind':'official-web-menu'}
for r in json.load(open('data/prospects-100/followup-menus.json')):
 if r['name']=='Al Farah':out[r['name']]={**r,'sourceUrl':r['url'],'review':'Correct Al Farah Restaurant Khalidiya branch; gourmet store excluded','status':'partial','sourceKind':'published-delivery-menu'}
base=Path('apps/backend/packages/api/private/hall-assets/prospects/research/hatay-turkish-restaurant/menu-review');capture=json.loads((base/'result.json').read_text());apis=capture['apis'];categories=json.loads((base/next(a['file'] for a in apis if 'get_categories' in a['url'])).read_text());items=json.loads((base/next(a['file'] for a in apis if 'get_items' in a['url'])).read_text());cat={str(c['id']):c['name_en'] for c in categories};source='https://menu.hatayturkrestaurant.com/'
out['Hatay Turkish Restaurant']={'name':'Hatay Turkish Restaurant','sourceUrl':source,'review':'Official public items/category API; only is_available=1 imported; source explicitly excludes VAT','status':'complete','sourceKind':'official-public-menu-api','items':[{'name':i['title_en'],'category':cat.get(str(i['category_id']),'Menu'),'priceFils':round(float(i['offer_price'] or i['price'])*100),'priceNote':'Source price excludes VAT','description':i['description_en'],'sourceUrl':source,'imageUrl':urljoin(source,i['hero_image']),'sourceItemId':str(i['id']),'extraction':'official-public-menu-api'} for i in items if i['is_available']==1]}
items=[]
for s in json.load(open('data/prospects-100/additional-menu-assets.json')):
 if s.get('format')!='pdf' or s.get('restaurant')!='Erth Restaurant':continue
 d=pymupdf.open(s['asset']);text='\n'.join(p.get_text() for p in d)
 if not (text.startswith('FOOD MENU') or text.startswith('BEVERAGES MENU')) or len(text)<500:continue
 for pageidx,p in enumerate(d):
  lines=[x.strip() for x in p.get_text().splitlines() if x.strip()]
  for i,line in enumerate(lines):
   if not re.fullmatch(r'\d{1,3}',line) or i==0:continue
   name=lines[i-1]
   if not re.search('[A-Za-z]',name):raise ValueError('Ambiguous Erth price pairing')
   items.append({'name':name,'category':'Food' if text.startswith('FOOD') else 'Beverages','priceFils':int(line)*100,'sourceUrl':s['url']+'#page='+str(pageidx+1),'imageUrl':None,'extraction':'inspected-pdf-text','sourceSha256':s['sha256']})
out['Erth Restaurant']={'name':'Erth Restaurant','sourceUrl':'https://www.erthrestaurant.ae/','status':'complete','sourceKind':'official-pdf-menu','review':'English food and beverage menu linked recursively from official menu PDF; each adjacent name/price pair retained','items':items}
# The official Himalayan page explicitly publishes a selection, with variant prices.
base=Path('apps/backend/packages/api/private/hall-assets/prospects/research/himalayan-palace-restaurant-and-grill/menu-review');lines=[x.strip() for x in (base/'source.txt').read_text().splitlines() if x.strip()];items=[]
for i,line in enumerate(lines):
 m=re.fullmatch(r'(from )?AED (\d+)(?: / \d+)*',line)
 if m and i>0:items.append({'name':lines[i-1],'category':'Published selection','priceFils':int(m.group(2))*100,'priceNote':line,'optionsRequireReview':bool(m.group(1) or '/' in line),'sourceUrl':'https://hpgrills.ae/menu/','imageUrl':None,'extraction':'inspected-official-menu-text'})
out['Himalayan Palace Restaurant and Grill']={'name':'Himalayan Palace Restaurant and Grill','sourceUrl':'https://hpgrills.ae/menu/','status':'partial','sourceKind':'official-web-selection','review':'Official website states full menu has 250+ dishes; only the 36 published entries imported, variants retain source price string','items':items}
outpath.write_text(json.dumps(list(out.values()),ensure_ascii=False,indent=2));print([(r['name'],len(r['items'])) for r in out.values()])
