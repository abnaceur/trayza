import json,sys,re
from pathlib import Path
sys.path.insert(0,str(Path(__file__).parent));from research import fetch,ROOT
root=ROOT/'beirut-sur-mer';base='https://qr.mydigimenu.com/48e738da-2e0e-4e98-ad16-133234da8e64';menus=json.load(open(root/'menu-review/b76d20902a4a1ff9802d6e5f5801dbba44ce454fca14e52ddb66f6ea0d76b01a.json'));items=[];audit=[]
for menu in menus:
 if not menu['published']:continue
 if menu.get('pdf_menu'):
  try:
   meta,data=fetch(menu['pdf_file'],root);audit.append({'menu':menu['menu_title'],'pdf':meta})
  except Exception as e:audit.append({'menu':menu['menu_title'],'url':menu['pdf_file'],'error':str(e)})
  m=re.search(r'(\d+) AED',menu['menu_title'])
  if m:items.append({'name':menu['menu_title'],'category':'Set menus','priceFils':int(m[1])*100,'description':'Published set menu; see restaurant source for included courses.','sourceUrl':base,'imageUrl':None,'extraction':'official-pdf-menu-title'})
  continue
 url='https://api.mydigimenu.com/api/qr-menu-children/48e738da-2e0e-4e98-ad16-133234da8e64/?menu='+str(menu['id'])+'&platform=qr&limit=1500&page=1'
 meta,data=fetch(url,root);state=json.loads(data);assert not state['next'];lookup={x['id']:x for x in state['results']};count=0
 for x in state['results']:
  if x['type']!='item' or x.get('show_item') is False or x.get('availability',{}).get('is_available') is False:continue
  category=[];parent=lookup.get(x['section']);seen=set()
  while parent:
   assert parent['id'] not in seen;seen.add(parent['id']);category.insert(0,parent['item_names'].get('en','Menu').strip());parent=lookup.get(parent['section'])
  if any('shisha' in c.lower() for c in category):continue
  prices=[p for p in x['price'] if isinstance(p.get('price'),(int,float))];options=[{'name':p['description'].get('en','') or 'Published option '+str(i+1),'priceFils':round(p['price']*100)} for i,p in enumerate(prices)]
  items.append({'name':x['item_names']['en'].strip(),'category':' / '.join(category) or menu['menu_title'],'description':x['item_descriptions'].get('en','').strip(),'priceFils':min(p['priceFils'] for p in options) if options else None,'priceOptions':options if len(options)>1 else [],'optionsRequireReview':len(options)>1 or bool(x.get('modifiers')),'sourceItemId':str(x['id']),'sourceUrl':base,'imageUrl':x.get('image'),'extraction':'official-menu-public-api','priceNote':next((lookup[k].get('note','') for k in seen if lookup[k].get('note')),'')});count+=1
 audit.append({'menu':menu['menu_title'],'source':meta,'items':count})
items=list({(i['name'],i['category'],i['priceFils']):i for i in items}.values());out=json.load(open('data/prospects-100/official-menu-cards.json'));out=[r for r in out if r['name']!='Beirut Sur Mer'];out.append({'name':'Beirut Sur Mer','sourceUrl':base,'sourceKind':'official-menu-platform','status':'partial' if any(a.get('error') for a in audit) else 'complete','items':items,'audit':audit,'notes':'Food and beverages imported; shisha excluded because it is not a food or beverage product.'});Path('data/prospects-100/official-menu-cards.json').write_text(json.dumps(out,ensure_ascii=False,indent=2));print('Beirut Sur Mer',len(items))
