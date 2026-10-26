import sys,json,re
from pathlib import Path
sys.path.insert(0,'.hall-tools/prospect-python');from bs4 import BeautifulSoup
source=json.load(open('data/prospects-100/tashas-location-source.json'))['source'];soup=BeautifulSoup(Path(source['asset']).read_text(),'html.parser');items=[];pending=[];category='';menu=''
for slide in soup.select('tag-restaurant-menu .restuarant-slide'):
 menu=BeautifulSoup(slide.get('data-menutitle','').replace('_',' '),'html.parser').get_text(' ',strip=True)
 for el in slide.select('.slide-contents > h2,.slide-contents > h3,.slide-contents > p'):
  if el.name in ['h2','h3']:category=el.get_text(' ',strip=True);continue
  if not el.find('strong'):continue
  text=el.get_text(' ',strip=True).replace('\xa0',' ');first=el.find('strong').get_text(' ',strip=True).strip('* ');lines=el.decode_contents().split('<br/>');firstline=BeautifulSoup(lines[0],'html.parser').get_text(' ',strip=True).replace('\xa0',' ')
  m=re.match(r'^\*?\s*'+re.escape(first)+r'\s+(\d+(?:\.\d+)?)\s*$',firstline)
  if not m:pending.append({'category':category,'text':text});continue
  desc=BeautifulSoup('<br/>'.join(lines[1:]),'html.parser').get_text(' ',strip=True);desc=re.split(r'allergens\s*:',desc,flags=re.I)[0].strip()
  items.append({'name':first,'category':menu+' · '+category,'priceFils':round(float(m[1])*100),'description':desc,'sourceUrl':source['url'],'imageUrl':None,'extraction':'official-location-menu-html','priceNote':'Includes 5% VAT.'+(' Breakfast served until 6pm.' if category=='breakfast' else '')})
# Review grouped prices explicitly; no price is assigned to an unpriced extra.
def add(name,price,category,description='',options=None):
 item={'name':name,'category':'classic menu · '+category,'priceFils':price*100,'description':description,'sourceUrl':source['url'],'imageUrl':None,'extraction':'official-location-menu-html-reviewed','priceNote':'Includes 5% VAT.'}
 if options:item.update(optionsRequireReview=True,priceOptions=[{'name':n,'priceFils':p*100} for n,p in options])
 items.append(item)
for row in pending[:]:
 m=re.match(r'(.+?) (\d+) (cheese|chicken) option (\d+) (.+)',row['text'])
 if m:
  name,base,opt,extra,desc=m.groups();add(name,int(base),row['category'],re.split('allergens:',desc)[0].strip(),[('Original',int(base)),(opt.title()+' option',int(extra))]);pending.remove(row)
for name,price in [('olives',14),('baby spinach',22),('sun-dried tomatoes',16),('rocket',18),('mozzarella',14),('parmesan',14),('cheddar',14),('feta',14),('goat cheese',20),('avo',20),('grilled portabello mushrooms',28),('cherry tomatoes',16),('caramelised onions',10),('beef bacon',28),('chicken breast',20),('salmon fillet',68),('smoked salmon',60),('prawns',77),('breakfast sausage',28),('halloumi',28),('fresh berries',25),('egg',6),('yoghurt',16),('granola',16),('nutella',12),('peanut butter',10)]:add(name,price,'extras')
for name,price in [('baby potatoes',28),('asparagus',28),('broccoli',28),('fries',22),('rice',22),('side green salad',46),('side greek salad',44),('prego sauce',24),('lemon butter sauce',28),('mushroom sauce',28),('pepper sauce',28)]:add(name,price,'sides & sauces')
for name,price in [('espresso',21),('double espresso',25),('macchiato',24),('caffe long black',25),('greek coffee',24),('cappuccino normale',28),('cappuccino petite',26),('cortado',25),('flat white',28),('caffe latte',28),('spanish latte',32),('organic turmeric latte',29)]:add(name,price,'hot coffees')
for name,price in [('acqua panna 50cl',19),('acqua panna 75cl',29),('san pellegrino 50cl',19),('san pellegrino 75cl',29),('coke',17),('diet coke',17),('coke zero',17),('sprite',17),('ginger ale',17),('soda water',17)]:add(name,price,'bottled drinks')
for item in items:
 if item['category'].endswith(' · pasta'):item['priceNote']+=' Choice of spaghetti, penne, fettuccine or rigatoni; gluten-free penne or spaghetti +AED 8.'
 if item['category'].endswith(' · toasted sandwiches & croissants'):item['priceNote']+=' White, brown or rye bread; gluten-free white/brown +AED 2; croissant +AED 4.'
 if item['name'] in ['classic','mini','plain omelette or scrambled','spanish omelette']:item['description']+=' Served with toast, butter and jam.'
pending=[r for r in pending if r['category'] not in ['hot coffees','pasta','extras']]
assert not pending,pending
assert len(items)>130
Path('data/prospects-100/tashas-menu-audit.json').write_text(json.dumps({'source':source,'imported':len(items),'pending':pending},indent=2))
p=Path('data/prospects-100/official-menu-cards.json');rows=json.loads(p.read_text());rows=[r for r in rows if r['name']!='Tashas Cafe'];rows.append({'name':'Tashas Cafe','sourceUrl':source['url'],'sourceKind':'official-location-menu-html','status':'complete','items':items,'notes':'Published Al Bateen classic and signature menus including extras, sides, drinks and explicit price options. Restaurant confirmation remains pending.'});p.write_text(json.dumps(rows,ensure_ascii=False,indent=2));print('Tashas',len(items),'pending groups',len(pending));print(json.dumps(pending,ensure_ascii=False,indent=2))
