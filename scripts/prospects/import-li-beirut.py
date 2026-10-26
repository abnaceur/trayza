import json
from pathlib import Path
source=next(r['source'] for r in json.load(open('data/prospects-100/followup-pages-round3.json')) if r['name']=='Li Beirut');items=[]
def add(category,entries):
 for e in entries.split(';'):
  name,price=e.rsplit('|',1);items.append({'name':name,'category':category,'priceFils':int(price)*100,'sourceUrl':source['url'],'imageUrl':None,'extraction':'official-pdf-native-and-visual-review','priceNote':'Published PDF price; current applicability requires restaurant confirmation. Includes applicable service charges, local fees and taxes.'})
add('Chef Jouni’s Family Recipes',"Basterma and Cheese|55;Eggplant Experience|55;Kunafa Wrapped Tiger Prawns|125;Warak Enab and Kousa|165;Chocolate Sambousek|50;Cheese Mamoul|50")
add('On the Side','Li Beirut Fries|35;Roasted Cauliflower|35;Vermicelli Rice|25')
add('Cold Mezzah','Beetroot Mutabel|48;Hummus|40;Mutabel|40;Mohamara|40;Fattoush Salad|40;Tabouleh|40;Garlic Labneh|40;Vine Leaves|40;Baba Ghanouj|40;Rocca & Zaatar|40;Shanklish|40;Hummus Beiruty|40;Samak Tagine|40;Loubieh bel Zeit|40;Raw Kebbeh Tartare|85')
add('Hot Mezzah','Lentil Soup|50;Meat Kebbeh|50;Meat Sambousek|50;Cheese Rokakat|50;Spinach Fatayer|50;Sujok Wrap|50;Hummus bel Laham|55;Chargrilled Chicken Wings|65;Makanik|60;Chicken Livers|65;Halloumi Cheese|50;Batata Harra|50;Kebbeh Meshwiyeh|60;Falafel|50;Prawns Provincial|110')
add('From the Heart of Lebanon',"Kebbeh Bel Laban|130;Slow Cooked Lamb Shank|155;Dolma’s|95")
add('Straight off the Charcoals','Kebab Keshkask|130;Arabic Mixed Grill|195;Arayes|80;Cheese Arayes|85;Shishlik Kebab|190;Riyash|190;Chargrilled Whole Seabass Butterfly|195;Laham Meshwi|175;Beiruty Kebab|130;Chargrilled Baby Chicken|160;Shish Taouk|150;Chargrilled Mixed Seafood|335;Chargrilled Tiger Prawn|180')
add('Sweetly Addictive','Pistachio Mohalabia|45;Aish Al Saraya|55;Arabic Coffee Chocolate Globe|55;Halawa bil Jeben|50;Umm Ali|50;Baklava|50;Ashta bel Assal|50;Cheese Kunafa|50;Sundae Ice Cream|45')
for i in items:
 if i['name'] in ['Prawns Provincial','Riyash','Chargrilled Mixed Seafood']:i['priceNote']+=' Source also lists AED 60 (HB); this conditional rate requires restaurant confirmation.'
 if i['name']=='Kebbeh Bel Laban':i['priceNote']+=' English price AED 130; Arabic column appears AED 135. Confirm discrepancy.';i['optionsRequireReview']=True
p=Path('data/prospects-100/official-menu-cards.json');rows=json.loads(p.read_text());rows=[r for r in rows if r['name']!='Li Beirut'];rows.append({'name':'Li Beirut','sourceUrl':source['url'],'sourceKind':'official-menu-pdf','status':'complete','items':items,'notes':'All food items in the six-page Hilton-hosted PDF. Source URL version dates to 2021; prices and current menu require restaurant verification. Conditional HB prices and language discrepancy explicitly flagged.'});p.write_text(json.dumps(rows,ensure_ascii=False,indent=2));print('Li Beirut',len(items))
