import csv,json
from pathlib import Path
source=json.load(open('data/prospects-100/taparelle-menu-image.json'));rows=list(csv.DictReader(open('data/prospects-100/taparelle-reviewed.tsv'),delimiter='\t'));items=[]
notes={'Focaccia col Formaggio':'Add veal ham AED 10; add Iberico beef AED 25.','Artichoke Risotto':'Menu lists AED 95 with burrata 75g; confirm the option with the restaurant.','Diavola':'Menu lists AED 75 with gorgonzola; confirm the option with the restaurant.','Potato Pizza':'Menu lists AED 95 with pancetta; confirm the option with the restaurant.','Siciliana':'Add egg AED 10.'}
for r in rows:
 note='5% VAT and service charge included.'
 if r['category'] in ['Pasta','Wood Fired Pizza']:note+=' Add fresh truffle (10g) AED 20.'
 if r['name'] in notes:note+=' '+notes[r['name']]
 items.append({'name':r['name'],'category':r['category'],'priceFils':int(r['AED'])*100,'sourceUrl':source['url'],'imageUrl':None,'extraction':'visually-reviewed-official-menu-image','priceNote':note})
kids=json.load(open('data/prospects-100/taparelle-kids-menu-image.json'))
for name,price,description in [('Mini Chicken Milanese',30,'Crispy fried chicken tenders'),('Kids Margherita',35,'Tomato sauce, mozzarella'),('Kids Diavola',40,'Tomato sauce, mozzarella and salami'),('Spaghettoni & Meatballs',35,'Minced chicken and beef, tomato sauce, parmesan'),('Butter Cheese Pasta',30,'Penne, butter parmesan sauce'),('Pomodoro Pasta',30,'Penne, tomato sauce, parmesan cheese'),('Pasta au Gratin',35,'Lumache pasta, bechamel sauce and a crispy parmesan layer'),('Fish Cakes',35,'Crispy breadcrumb fish pieces'),('Frites',35,'Triple cooked Agria potatoes, crispy')]:items.append({'name':name,'category':'Kids menu','priceFils':price*100,'description':description,'sourceUrl':kids['url'],'imageUrl':None,'extraction':'visually-reviewed-official-menu-image','priceNote':'5% VAT and service charge included.'})
out=json.load(open('data/prospects-100/official-menu-cards.json'));out=[r for r in out if r['name']!='Taparelle'];out.append({'name':'Taparelle','sourceUrl':'https://www.taparelle.com/menu','sourceKind':'official-menu-image','status':'complete','items':items,'notes':'Published August 2026 a-la-carte and kids menus transcribed and visually checked.'});Path('data/prospects-100/official-menu-cards.json').write_text(json.dumps(out,ensure_ascii=False,indent=2));print('Taparelle',len(items))
