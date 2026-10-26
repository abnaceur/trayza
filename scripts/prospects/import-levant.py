import json
from pathlib import Path
captures=json.load(open('data/prospects-100/menu-page-captures-round9.json'));capture=next(r for r in captures if r['name']=='Levant Oriental');api=next(a for a in capture['apis'] if a['url'].endswith('/flat-list'));entries=json.load(open('apps/backend/packages/api/private/hall-assets/prospects/research/levant-oriental/menu-review/'+api['file']));lookup={e['_id']:e for e in entries};loaded=json.load(open('data/prospects-100/levant-loaded-menu.json'));images=[i['url'] for i in loaded['images'] if 'blur(' not in i['url']];items=[]
for e in entries:
 if e['type']!='item' or not e.get('published') or e.get('soldout') or e.get('is_available') is False:continue
 name=e['name'].get('en');prices=[p for p in e.get('prices',[]) if isinstance(p.get('value'),(int,float))];assert name and prices
 parent=lookup.get(e['parentId']);assert parent and parent['type']=='section'
 path=e.get('image');url=next((u for u in images if path and u.endswith('/'+path)),None)
 items.append({'name':name.strip(),'category':parent['name']['en'].strip(),'description':(e.get('description',{}).get('en') or '').strip(),'priceFils':round(min(p['value'] for p in prices)*100),'priceNote':'VAT not included, as stated on the source menu. '+(e.get('note',{}).get('en') or ''),'sourceUrl':capture['url'],'imageUrl':url,'extraction':'official-published-menu-api','sourceProductId':e['_id']})
assert len(items)>200
p=Path('data/prospects-100/official-menu-cards.json');rows=json.loads(p.read_text());rows=[r for r in rows if r['name']!='Levant Oriental'];rows.append({'name':'Levant Oriental','sourceUrl':capture['url'],'sourceKind':'official-published-menu-api','status':'complete','items':items,'notes':'Published available menu items from the restaurant-linked FineDine menu. Source explicitly excludes VAT; this is shown with each price.','audit':{'api':api,'sourceCount':len(entries),'imported':len(items),'photographs':sum(bool(i['imageUrl']) for i in items)}});p.write_text(json.dumps(rows,ensure_ascii=False,indent=2));print('Levant Oriental',len(items),'photos',sum(bool(i['imageUrl']) for i in items))
