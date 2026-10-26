import json
from pathlib import Path
items=[]
def add(page,category,text,options=None):
 for e in text.split(';'):
  name,prices=e.rsplit('|',1);values=[int(p)*100 for p in prices.split('/')];i={'name':name,'category':category,'priceFils':min(values),'imageUrl':None,'sourceUrl':'https://starsnbars.ae/img/'+page+'.jpg','extraction':'visually-reviewed-official-menu-image','optionsRequireReview':len(values)>1,'priceNote':'Includes 5% VAT. Source states 10% service charge on bills above AED 2,000.'}
  if len(values)>1:
   if options:assert len(options)==len(values);i['priceOptions']=[{'name':n,'priceFils':p} for n,p in zip(options,values)]
   else:i['priceNote']+=' Source lists AED '+prices+'; serving sizes require confirmation.'
  items.append(i)
add('fmenu1','Appetizers','Ultimate Nachos|65/95;Potato Tart|49;Chicken Wings|59/95;Crispy Calamari|59;Garlic Shrimps|59;Queso Fundido|59;Garlic Knots|45;Chicken Tenders|59;Mozzarella Sticks|49/75;Loaded Fries|45')
add('fmenu1','Salads & Sandwiches','Caesar Salad|60;Garden Salad|65;Burrata|75;New York Sandwich|75;Hot Honey Salami|75;Nashville Hot Chicken Wrap|75;Chicken & Avocado Wrap|75')
add('fmenu1','From the Grill','Black Angus Rib Eye 350g|220;USDA Angus Tenderloin 300g|249;Angus Flank Steak 300g|199')
add('fmenu1','House Special','The Camembert Mac & Cheese|75;Braised Beef Cheek|135;Tuscan Chicken Pasta|99;Chicken Marsala|99;Chargrilled Chicken|99;Beer Battered Fish and Chips|105;Grilled Salmon|115')
add('fmenu2','Burgers','The Steakhouse Burger|105;Original Big Smoke|95;Fried Chicken Burger|80;Smash Burger|80;Veggie Burger|80;Signature Burger|95;Hell Yeah! Burger|95;Classic Cheese Burger|90;Texas Chili Burger|90;Smoked Brisket Burger|95;Jalapeño Fried Chicken|85')
add('fmenu2','Classic Tex-Mex','Sizzling Fajitas|99/110/110/95;Cheese Quesadilla|79/85/80/75;SNB Tacos|95/105/105/90',['Chicken','Steak','Prawns','Beans & Corn'])
add('fmenu2','Pizza','Margherita|75;The Vegan Crust|80;The Brooklyn Jam|85;Smoky BBQ Chicken|85;Hot Honey Pepperoni|85;Buffalo Chicken Pizza|85;Pepperoni|85;Chicken Rosso Pizza|85')
add('fmenu2','Desserts','Churros|40;Sticky Toffee Pudding|40');add('fmenu2','Milkshakes','Classic|35;Kitkat Crust|40;Ferrero Fantasy|40')
add('bmenu1','Draught Beer','Amstel|45;Birra Moretti|55;Brewdog Punk IPA|60;Guinness|60;Heineken|46;Hoegaarden|50;SNB Premium|44;Somersby Cider|55;Oryx Blonde|45')
add('bmenu1','Bottled Beers, Ciders & Seltzer','Amstel Light|35;Heineken|36;Corona|38;Savanna Cider|38;White Claw|39')
add('bmenu1','Cocktails','Aperol Spritz|60;SNB Cold Brew Martini|65;Lynchburg Lemonade|65;Amaretto Sour|68;Negroni|70;Woodford Old Fashioned|70;Paloma|70;Sherry Cobbler|68;Sea Breeze|65;Suffering Bastard|70;Piña Colada|65;Mojito|62;French 75|70;Cuba Libre|68;White Lady|68')
add('bmenu1','White Wine','SNB Sauv Blanc|37/170;SNB Pinot Grigio|38/175;SNB Chardonnay|42/190;Dark Horse Chardonnay|230;Gavi di Gavi Cossetti|290')
add('bmenu1','Red Wine','SNB Cab Sauvignon|37/170;SNB Merlot|38/175;SNB Shiraz|42/190;Piccini Pinocchio|175;Apothic Red|250')
add('bmenu1','Rosé Wine','SNB Rosé|36/165;Sabourin Gran Reserva|240')
add('bmenu1','Bubbly','SNB Sparkling Wine|40/190;Perrier-Jouët Grand Brut|540;Perrier-Jouët Belle Époque|1250;Dom Pérignon Blanc|1850')
add('bmenu2','Vodka',"Absolut|36;Tito's|40;Grey Goose|70;Belvedere|50;Ketel One|50")
add('bmenu2','Gin','Beefeater|32;Beefeater Pink|40;Bombay Sapphire|46;Bulldog|39;Hendricks|50;Monkey 47|70')
add('bmenu2','Rum','Havana Club 3YO|32;Havana Club Especial|40;Bacardi 4Y|45;Bacardi 8Y|50;Zacapa 23|60;Diplomatico|50')
add('bmenu2','Brandy & Cognac','Klipdrift|30/42',['Standard','Premium']);add('bmenu2','Brandy & Cognac','Hennessy VS|50;Hennessy VSOP|82;Hennessy XO|180;Martell VSOP|70;Rémy Martin VSOP|75;Rémy Martin XO|135')
add('bmenu2','Blended & Single Malt Whisky','Johnnie Walker Red Label|32;Johnnie Walker Black Label|47;Johnnie Walker Platinum|135;Johnnie Walker Blue Label|195;Chivas Regal 12Y|45;Chivas 18Y|75;Chivas 25Y|200;Glenfiddich 12Y|56;The Macallan 12Y|60')
add('bmenu2','American, Irish & Japanese Whiskey',"Jack Daniel's|45;Jack Daniel's Honey|55;Jack Daniel's Fire|55;Jack Daniel's Apple|55;Jack Daniel's Single Barrel|65;Gentleman Jack|60;Jameson|45;Woodford Reserve|55;Nikka from the Barrel|60")
add('bmenu2','Tequila','El Jimador Silver|30;El Jimador Reposado|30;Patrón Silver|58;Patrón Reposado|60;Patrón Añejo|90;Don Julio 1942|220;Clase Azul Reposado|245')
add('bmenu2','Soft Drinks & Water','Soft Drinks|22;Red Bull|39');add('bmenu2','Soft Drinks & Water','Arwa Water|10/20',['500ml','1.5L']);add('bmenu2','Soft Drinks & Water','San Pellegrino|15/25',['500ml','750ml'])
add('bmenu2','Mocktails','Wild Card|35;Papa Dot|35;Boojongo|35;Shah|35')
add('bmenu2','Liqueurs & Aperitives',"Jagermeister|30;Malibu|35;Amaretto|40;Amarula|40;Bailey's|40;Sambuca|42;Fernet Branca|40;Absinthe|40")
notes={'Ultimate Nachos':'Add chicken AED 15, chili con carne AED 18 or pulled brisket AED 18.','Loaded Fries':'Add brisket, dynamite chicken or chili con carne AED 15 each.','Caesar Salad':'Add chicken AED 15 or prawn AED 19.','The Camembert Mac & Cheese':'Add grilled chicken AED 15 or pulled brisket AED 20.','Chicken Tenders':'Add hot honey AED 5.','Chicken Wings':'Choose buffalo, BBQ, honey garlic, hot honey or Korean BBQ sauce.','Classic':'Vanilla, chocolate, strawberry or cookies n cream.'}
for i in items:
 if i['name'] in notes:i['priceNote']+=' '+notes[i['name']]
 if i['category']=='Burgers':i['priceNote']+=' Served with fries or house salad. Sweet potato or truffle fries upgrade AED 9.'
 if i['category']=='From the Grill':i['priceNote']+=' Choice of side and sauce: peppercorn, mushroom, blue cheese or mint chimichurri.'
p=Path('data/prospects-100/official-menu-cards.json');rows=json.loads(p.read_text());rows=[r for r in rows if r['name']!='Stars N Bars'];rows.append({'name':'Stars N Bars','sourceUrl':'https://starsnbars.ae/','sourceKind':'official-menu-images','status':'complete','items':items,'notes':'Four published food and bar menu pages visually transcribed. Unlabelled serving sizes remain explicitly flagged.'});p.write_text(json.dumps(rows,ensure_ascii=False,indent=2));print('Stars N Bars',len(items))
