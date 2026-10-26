"""Close explicitly audited gaps without claiming unpublished menu coverage."""
import json,sys
from pathlib import Path
sys.path.insert(0,'.hall-tools/prospect-python');from bs4 import BeautifulSoup
p=Path('data/prospects-100/official-menu-cards.json');rows=json.loads(p.read_text());audit=[]
r=next(r for r in rows if r['name']=='Tadka Mania')
for name,price,page in [('Royal Tadka Thali',29,6),('Ladoo (2 pcs)',6,7)]:
 if not any(i['name']==name for i in r['items']):r['items'].append({'name':name,'category':'Menu — page '+str(page),'priceFils':price*100,'sourceUrl':r['sourceUrl']+'#page='+str(page),'imageUrl':None,'extraction':'official-pdf-visually-reviewed-missing-row'})
assert len(r['items'])==155
r.update(status='complete',review='All 155 priced entries in the seven-page published PDF accounted for; two unmatched parser rows verified visually.',notes='Embedded dish photographs require individual crop and product identity review; illustrative group photographs are not assigned to dishes.')
audit.append({'name':r['name'],'pricedRows':155,'imported':155,'missing':[]})
r=next(r for r in rows if r['name']=='Al Farah');soup=BeautifulSoup(Path(r['source']['asset']).read_bytes(),'html.parser');state=json.loads(soup.find('script',id='__NEXT_DATA__').string)['props']['pageProps']['initialMenuState'];assert state['restaurant']['branchId']==695887
raw=[i for i in state['menuData']['items'] if i.get('name') and i.get('sectionId',0)>=0];lookup={str(i['id']):i for i in raw}
for i in raw:
 assert any(x['name']==i['name'] and x['priceFils']==round(i['price']*100) and x['category']==(i.get('originalSection') or i.get('sectionName') or 'Menu') for x in r['items']),i['name']
for i in r['items']:
 if i.get('sourceItemId') in lookup:i['description']=lookup[i['sourceItemId']].get('description') or ''
r.update(status='complete',review='Complete published snapshot of Al Farah Restaurant branch 695887; Al Farah Gourmet explicitly excluded.',notes='Published delivery-menu prices; in-restaurant prices and current availability require restaurant confirmation.')
audit.append({'name':r['name'],'branchId':695887,'sourceRows':len(raw),'imported':len(r['items']),'missing':[]})
p.write_text(json.dumps(rows,ensure_ascii=False,indent=2));Path('data/prospects-100/completed-snapshot-audit.json').write_text(json.dumps(audit,indent=2));print(audit)
