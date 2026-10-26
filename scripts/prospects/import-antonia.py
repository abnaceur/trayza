import json,sys
from pathlib import Path
sys.path.insert(0,'scripts/prospects');from research import BeautifulSoup
items=[]
for r in json.load(open('data/prospects-100/antonia-menu-pages.json')):
 s=BeautifulSoup(Path(r['source']['asset']).read_text(),'html.parser');extra={str(i['id']):i for i in json.loads(s.find('script',id='menuItemsJSON').string)}
 for a in s.select('a[data-open-menu-modal][data-id]'):
  e=extra[a['data-id']];container=a.find_parent(class_='menu-container-inner');heading=container.find(['h2','h3']) if container else None;options=[{'name':p['name'],'priceFils':round(p['price_raw']*100)} for p in e.get('prices',[])];v=a.get('data-price-raw');price=round(float(v)*100) if v else min((p['priceFils'] for p in options),default=None)
  items.append({'name':a['data-item-title'],'category':heading.get_text(' ',strip=True) if heading else r['label'],'description':e.get('description',''),'priceFils':price,'priceOptions':options,'optionsRequireReview':bool(options),'sourceUrl':r['source']['url'],'sourceItemId':a['data-id'],'imageUrl':a.get('data-image-modal-hd') or a.get('data-image'),'extraction':'official-tableqr-attributes'})
assert len(items)==179,len(items)
p=Path('data/prospects-100/official-menu-cards.json');rs=json.loads(p.read_text());rs=[r for r in rs if r['name']!='Antonia'];rs.append({'name':'Antonia','sourceUrl':'https://antonia.tableqr.co/branch/antonia-mamsha/','status':'complete','sourceKind':'official-tableqr-menu','review':'Mamsha branch, all four linked menus; 61 food, 98 beverages, 15 desserts and 5 promotions; source data attributes and variant JSON retained','items':items});p.write_text(json.dumps(rs,ensure_ascii=False,indent=2));print(len(items),sum(bool(i['imageUrl']) for i in items),'photographs')
