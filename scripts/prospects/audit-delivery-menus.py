"""Audit full published branch snapshots and retain descriptions without guessing missing choices."""
import json,sys
from pathlib import Path
sys.path.insert(0,'.hall-tools/prospect-python');from bs4 import BeautifulSoup
rows=json.load(open('data/prospects-100/delivery-menus.json'));audit=[]
for r in rows:
 if not r.get('items') or r['name']=='Al Farah':continue
 soup=BeautifulSoup(Path(r['source']['asset']).read_bytes(),'html.parser');state=json.loads(soup.find('script',id='__NEXT_DATA__').string)['props']['pageProps']['initialMenuState'];source=[i for i in state['menuData']['items'] if i.get('name') and i.get('sectionId',0)>=0];lookup={str(i['id']):i for i in source};imported={i['sourceItemId'] for i in r['items']};missing=set(lookup)-imported;aliases=[]
 for ident in missing:
  raw=lookup[ident];match=next((i for i in r['items'] if i['name']==raw['name'] and i['category']==(raw.get('originalSection') or raw.get('sectionName') or 'Menu') and i['priceFils']==round(raw['price']*100)),None);assert match,(r['name'],ident)
  aliases.append({'sourceItemId':ident,'normalizedInto':match['sourceItemId'],'reason':'Same published dish name, category and price'})
 for i in r['items']:i['description']=lookup[i['sourceItemId']].get('description') or ''
 r['coverage']='complete';r['coverageScope']='All products in the published delivery-menu snapshot for this branch';r['expectedProductCount']=len(r['items']);audit.append({'name':r['name'],'branchId':state['restaurant']['branchId'],'sourceUrl':r['source']['url'],'sourceProducts':len(source),'importedProducts':len(r['items']),'missing':[],'duplicateSourceEntries':aliases})
Path('data/prospects-100/delivery-menus.json').write_text(json.dumps(rows,ensure_ascii=False,indent=2));Path('data/prospects-100/delivery-menu-audit.json').write_text(json.dumps(audit,ensure_ascii=False,indent=2));print(len(audit),'published branch menus fully accounted for')
