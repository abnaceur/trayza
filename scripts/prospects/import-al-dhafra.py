import json
from pathlib import Path
s=json.load(open('data/prospects-100/dhafra-full-menu-source.json'));items=[]
def add(cat,page,text):
 for entry in text.split(';'):
  name,price=entry.rsplit('|',1);items.append({'name':name,'category':cat,'priceFils':int(price)*100,'sourceUrl':s['url']+'#page='+str(page),'imageUrl':None,'extraction':'official-pdf-visual-price-review','priceNote':'Published PDF price; current applicability and tax treatment require restaurant confirmation.'})
add('Mixed grills',5,'Mix Grill (Plate)|60;Mix Grill Al Dhafra|150;Kabab Platter|45;Tikka Platter|55;Shish Taouk Platter|45;Lamb Chop|65;Arayes Meat Platter|45;Chicken Grilled Half Charcoal|35;Chicken Grilled Full Charcoal|60')
add('Hot Mazza',6,'Fried Kebbeh 4 Pcs|60;Fried Kebbeh 8 Pcs|150;Spring Roll Cheese 6 Pcs|45;Spring Roll Cheese 12 Pcs|55;Spring Roll Mixed 6 Pcs|45;Spring Roll Mixed 12 Pcs|65;Vegetable / Steam or Grill|45;French Fries|35')
add('Set menus',9,'Seafood Set Menu — Gold|141;Seafood Set Menu — Premium|170;Seafood Set Menu — Gold / Kids|94;Mixed Grill Set Menu — Gold|141;Mixed Grill Set Menu — Premium|170;Chicken Nuggets Meal|29;Seafood Business Lunch — Gold|130;Mixed Grill Business Lunch — Gold|130')
add('Local food',10,'Biryani Chicken|40;Biryani Fish|80;Biryani Lamb|60;Thareed Meat|60;Gesheed|65;Harees|25;Madfoon Shrimps|80;Majbous Chicken|40;Majbous Fish|80;Majbous Meat|60')
add('Rice',12,'White Rice Big|20;Sayadia Rice Big|25;Biryani Rice Big|25')
add('Buffet',13,'Salad Buffet|35;Sweet Buffet|30;Salad, Soup and Sweet Buffet|70')
add('Soup',13,'Seafood Soup|30;Lentil Soup|20')
add('Juices',14,'Lemon Juice|16;Fruit Cocktail|16;Mango Juice|16;Apple Juice|16;Pineapple Juice|16;Orange Juice|16;Lemon with Mint/Ginger|16;Strawberry Juice|16;Watermelon Juice|16;Guava Juice|16')
add('Hot drinks',17,'Turkish Coffee|14;Ginger Milk|16;Moroccan Tea (Big)|40;Moroccan Tea (Small)|28;Espresso|12;Espresso Double|16;Green Tea|16')
add('Cold drinks',18,'7 Up|10;Mirinda|10;Pepsi|10;Perrier Water|16;Water (Big)|12;Water (Small)|6;Pepsi Diet|10;7 Up Diet|10;Mountain Dew|10;Soda Water|16')
for i in items:
 if 'Business Lunch' in i['name']:i['priceNote']+=' Business lunch is offered 12:00–18:00 in the source.'
 if i['name']=='Harees':i.update(optionsRequireReview=True,priceNote=i['priceNote']+' Source lists AED 25 / 45 without portion labels; confirm portion before ordering.',priceOptions=[{'name':'Published first price; portion unspecified','priceFils':2500},{'name':'Published second price; portion unspecified','priceFils':4500}])
 if i['name'] in ['Seafood Set Menu — Gold','Seafood Set Menu — Premium']:i['priceNote']+=' The restaurant website lists a different price (AED '+('149' if 'Gold' in i['name'] else '179')+'); restaurant confirmation required.';i['optionsRequireReview']=True
p=Path('data/prospects-100/official-menu-cards.json');rs=json.loads(p.read_text());rs=[r for r in rs if r['name']!='Al Dhafra Restaurant'];rs.append({'name':'Al Dhafra Restaurant','sourceUrl':s['url'],'status':'complete','sourceKind':'official-pdf-menu','items':items,'notes':'All 70 priced entries in the public PDF linked by the restaurant homepage; header and background photographs are category illustrations and cannot be reliably assigned to individual dishes. PDF/website set-menu price conflicts retained for review.'});p.write_text(json.dumps(rs,ensure_ascii=False,indent=2));print('Al Dhafra',len(items))
