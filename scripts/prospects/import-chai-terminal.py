"""Transcribe the visually reviewed official 12-page menu; retain source pages."""
import json,re
from pathlib import Path
sources={int(re.search(r'Page-(\d+)',r['source']['url'])[1]):r['source'] for r in json.load(open('data/prospects-100/image-menu-pages-round8.json')) if r['name'].startswith('Chai')};items=[]
def add(page,category,entries,options=None):
 for entry in entries.split(';'):
  name,prices=entry.strip().rsplit('|',1);values=[round(float(v)*100) for v in prices.split('/')];item={'name':name,'category':category,'priceFils':min(values),'sourceUrl':sources[page]['url'],'imageUrl':None,'extraction':'visually-reviewed-official-menu-image','priceNote':'Includes 5% VAT.','optionsRequireReview':len(values)>1}
  if len(values)>1:
   if options:assert len(options)==len(values);item['priceOptions']=[{'name':n,'priceFils':v} for n,v in zip(options,values)]
   else:item['priceNote']+=' Source lists AED '+prices+'; size mapping requires confirmation.'
  if name.startswith('3 '):item['priceNote']+=' During active offer period only.'
  items.append(item)
add(2,'Breakfast','Grilled Halloumi Plate|12;Shakshouka Plate|12;Falafel Plate|10;Labneh Plate|12;Foul Delight|14;Hummus Plate|16;Hummus Dip|10;Boiled Egg Set|11;Chai Terminal Breakfast Box|22;Terminal Club Sandwich|12;Student Breakfast|9;French Toast|8;Nutella Spread|8;Peanut Butter Spread|6;Fried Egg Tray|12;Omelette Mania Box|15;Breakfast Club Sandwich|10')
add(3,'Wrap N Roll','Shakshouka Wrap|7;Classic Omelette Wrap|4;Bread Omelette|4.5;Cheese Porotta Wrap|3.5;Cheese And Egg Wrap|6;Boiled Egg Wrap|3.5;Heritage Oman Chips Wrap|6;Chicken Mayo Wrap|6;Chicken Chilli Wrap|6;Minced Meat Wrap|6;Cheese N Butter Wrap|4.5')
add(3,'Tea','Karak|1.5/4;Kashmiri Tea|3/5;Black Tea|1.5/3;Green Tea|1.5/3;Fresh Milk Tea|3/5;Turkish Tea|5/8',['Regular','Medium'])
add(3,'Tea','Milk With Zafran|4;1 Liter Flask - Karak|55;1.5 Liter Flask - Karak|65;2 Liter Flask - Karak|75;1 Liter Flask - Kashmiri Tea|65;1.5 Liter Flask - Kashmiri Tea|85;2 Liter Flask - Kashmiri Tea|100')
add(3,'Coffee','Milk Coffee|4/7;Nescafe Coffee|3/6;Turkish Coffee|10/12',['Regular','Medium']);add(3,'Coffee','Ice Coffee|10')
add(4,'Turkish Tantuni','Tantuni Chicken Wrap|15;Tantuni Chicken Sandwich|18;Tantuni Chicken Yoghurt|22;Tantuni Beef Wrap|18;Tantuni Beef Sandwich|22;Tantuni Beef Yoghurt|25;Tantuni Chicken Meal|25;Tantuni Beef Meal|30;3 Tantuni Chicken Wrap|42;3 Tantuni Beef Wrap|50')
add(5,'Appetizers','French Fries|7/10;Spicy French Fries|10/12',['Regular','Large'])
add(5,'Appetizers','Cheesy Fries|12;Loaded Fries|15;Mozarella Cheese Sticks|15;Nuggets With Fries|13;Chicken Popcorn|10;Chicken Spring Rolls|14;Vegetable Spring Rolls|12;Honey Chicken Wings|15;Spicy Honey Chicken Wings|18;Kibbeh Fried|14;Falafel (6 pieces)|3;Hummus with Meat|18;Chicken Liver|14;Spicy Potato|12;Grape Leaves|15;Mutabbel|14')
add(6,'Sandwiches','Chicken Liver Sandwich|12;Minced Meat With Hummus|16;Falafel Sandwich|6;Hot Dog Sandwich Combo|8;Kebab Sandwich|14;Chicken Fillet Sandwich|15;Chicken Fajita Sandwich|16;Francisco|14;Shish Tawouk|12;Twister Chicken|12')
add(6,'Sandwiches','Philadelphia Sandwich|18/22',['Chicken','Beef'])
add(6,'Burgers','Smoky Grill Chicken Burger|18;Crunchy Zinger Burger|12;Zinger Sultan Burger|16;Chicken Burger Regular|8;Dynamite Fiery Chicken Burger|16;Supreme Beef Burger|22;Mushroom Swiss Beef Burger|18;Tete Homemade Beef Burger|16;Juicy Lucy Beef Burger|18')
add(7,'Shawarma','Chicken Shawarma Regular|6;Chicken Shawarma Saj|10;Shawarger Regular|10;Shawarger Chai Terminal|12;Arabic Shawarma Box|20;Shawarma Plate Regular|20;Shawarma Plate Large|35;Family Shawarma Box|55;Mega Arabic Shawarma Box|35;3 Chicken Shawarma Regular|15;3 Shawarger Regular|25')
add(7,'Kids Meal','Kids Burger Meal|10;Kids Nuggets Meal|12')
add(7,'Broasted','Snack Broast Box|16;Smart Broast Box|22;Classic Broast Box|44;Family Broast Box|64')
add(8,'Italian','Alfredo Pasta|28;Cordon Blue|28;Chicken Scallops|18;Arrabiata Pasta|28')
add(8,'Arabic','Fattah Kibbeh|20;Fattah Grape Leaves|22')
add(8,'Mexican','Dynamite Chicken|18;Dynamite Shrimps|24;Tacos|18')
add(8,'Add Ons',"Chai Terminal Special Sauce|2;Beef Patty|7;Tete's Homemade Beef Patty|7;Mozzarella Cheesesticks|3;Chicken Patty|6;Oman Chips|1;Slice Cheese|3;Turkey|3;Pickle|2;Mushroom|4;Hot Dog|2;Garlic Sauce|3;Tahini|3;Coleslaw|3")
add(9,'Salads','Fattoush Salad|14;Greek Salad|18;Caesar Salad|18')
add(9,'Desserts','Nutella Sundae|14;Mango Delight|14;Kulfi|6;Falooda|14;Fruit Platter|20')
add(9,'Drinks','Water|2/3',['Regular','Large'])
add(9,'Drinks','Soft Drinks (Kinza Lemon/Coke/Orange)|3;Redbull|13;Eker Ayran|10;Natakhtari|25;Caprisun Juice|3')
add(9,'Cocktail','Chai Terminal Cocktail|15;Tabaqat|12;Beetroot Detox|10/13;Knight Rider|15')
add(10,'Juice','Mango|10/13;Pineapple|10/13;Orange|10/13;Carrot|10/13;Watermelon|10/13;Green Apple|10/13;Frosted Lemonade|8/10;Pomegranate Bliss|12/14;Avocado Juice With Honey|10/13',['Regular','Large'])
add(10,'Juice','Any Fresh Juice Bottle|25/35/45',['1 liter','1.5 liter','2 liter']);add(10,'Juice','Juicy Duos|15')
add(11,'Smoothies','Mango|12;Strawberry|12')
add(11,'Milkshakes','Nutella Milkshake|15;Strawberry Icecream|15;Bounty Milkshake|15;Power Milkshake|15')
add(11,'Mocktails','Pinaclada|15;Pink Lady|15;French Mocktail|15')
add(11,'Mojitos','Passion Fruit|16;Blue Lagoon|16;Strawberry|16;Candy Crush Kinza Lemon|18;Candy Crush Vitamin C|20;Candy Crush Redbull|25')
p=Path('data/prospects-100/official-menu-cards.json');rows=json.loads(p.read_text());rows=[r for r in rows if r['name']!='Chai Terminal Cafe and Restaurant'];rows.append({'name':'Chai Terminal Cafe and Restaurant','sourceUrl':'https://chaiterminalcafe.com/menu/','sourceKind':'official-menu-images','status':'complete','items':items,'notes':'All priced entries on ten food/drink pages of the twelve-page official menu visually transcribed. Embedded dish photographs require individual crop and identity review.'});p.write_text(json.dumps(rows,ensure_ascii=False,indent=2));print('Chai Terminal',len(items))
