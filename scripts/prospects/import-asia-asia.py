"""Import the branch-specific official menu; retain explicit source and price choices."""
import json,re
from pathlib import Path
sources=json.load(open('data/prospects-100/asia-asia-menu-pages.json'));items=[]
categories=['SEAFOOD & RAW','SASHIMI 3 PIECES','NIGIRI 2 PIECES','MAKI','SMALL DISHES','TEMPURA','DIM SUM 4 PIECES','BAO BUN','KUSHIYAKI','SIGNATURES','ROBATA','SIDE DISHES','DESSERTS']
allergens=r'\s+(?:(?:C|D|E|F|G|L|MU|N|R|S|SE|SO|SU|V)(?:,\s*|$))+$'
category='';prefix='';last=None
for line in Path(sources[0]['asset']+'.txt').read_text().splitlines():
 s=line.strip()
 if s in categories:category=s.title();prefix='';last=None;continue
 if s.startswith('CRISPY AROMATIC DUCK'):prefix='Crispy Aromatic Duck – ';last=None;continue
 if s.startswith('SWEET & SOUR SO'):prefix='Sweet & Sour – ';last=None;continue
 if s=='DESSERT PLATTER':prefix='Dessert Platter – ';last=None;continue
 m=re.match(r'^(.+?)\s{3,}(\d+)\s*$',line)
 if m and category:
  name=re.sub(allergens,'',m[1].strip()).strip();name=prefix+name
  last={'name':name.title(),'category':category,'priceFils':int(m[2])*100,'description':'','imageUrl':None,'sourceUrl':sources[0]['url'],'extraction':'official-native-pdf','priceNote':'Includes 5% VAT.'};items.append(last);continue
 if not s:last=None;continue
 if last and not s.startswith(('C - Celery','N - Nuts','Consumption','Please notify','All prices')):last['description']+=' '+s
items.append({'name':'Five-course Tasting Menu','category':'Tasting menu','priceFils':49500,'priceNote':'Per person; optional sommelier pairings AED 165 per person.','description':'Hiyayakko and ama ebi nigiri; robata prawns and wonton; Chilean sea bass; Mongolian wagyu; dark chocolate spicy mousse.','imageUrl':None,'sourceUrl':sources[0]['url'],'extraction':'official-native-pdf'})
# Single-price drinks are unambiguous; multi-price wine/spirit tables remain under review.
category='';last=None
for line in Path(sources[1]['asset']+'.txt').read_text().splitlines():
 s=line.strip()
 if s.isupper() and len(s)>3 and not re.search(r'\s{3,}|\d',s) and s not in ['ABU DHABI','DRINKS']:
  category=s.title();last=None;continue
 m=re.match(r'^(.+?)\s{3,}(\d+)\s*$',line)
 if m and category and not re.search(r'\s{3,}\d',m[1]) and not m[1].strip().isdecimal():
  last={'name':m[1].strip(),'category':category,'priceFils':int(m[2])*100,'description':'','imageUrl':None,'sourceUrl':sources[1]['url'],'extraction':'official-native-pdf','priceNote':'Includes 5% VAT.'};items.append(last);continue
 if not s:last=None;continue
 if last and not s.startswith('All prices') and not re.search(r'\s{3,}\d',line):last['description']+=' '+s
for i in items:
 i['description']=i['description'].strip()
 if i['name']=='Dim Sum Gala Basket':i['category']='Dim Sum 8 Pieces'
 if i['name'].startswith('Crispy Aromatic Duck'):i['category']='Crispy Aromatic Duck';i['description']='Pancake, spring onion, cucumber, hoisin'
 if i['name'].startswith('Sweet & Sour'):i['description']='Pineapple, pepper, pomegranate, dragon fruit'
 if i['name']=='Tiger':i['category']='Draft Beer';i['priceNote']='Pint. Includes 5% VAT.'
assert len(items)>90
p=Path('data/prospects-100/official-menu-cards.json');rows=json.loads(p.read_text());rows=[r for r in rows if r['name']!='Asia Asia'];rows.append({'name':'Asia Asia','sourceUrl':sources[0]['url'],'sourceKind':'official-menu-pdf','status':'partial','items':items,'notes':'Official Abu Dhabi March 2026 food menu and September 2026 drinks menu. Multi-size drinks tables still require verification.'});p.write_text(json.dumps(rows,ensure_ascii=False,indent=2));print('Asia Asia',len(items))
