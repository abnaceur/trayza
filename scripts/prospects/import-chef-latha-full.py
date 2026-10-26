import json
from pathlib import Path
source='https://cheflathaskitchen.com/menu/chef_lathas_menu.pdf';items=[]
def add(cat,page,entries):
 for entry in entries.split(';'):
  name,price=entry.rsplit('|',1);items.append({'name':name,'category':cat,'priceFils':None if price=='?' else int(price)*100,'sourceUrl':source+'#page='+str(page),'imageUrl':None,'extraction':'visually-reviewed-official-takeaway-pdf','priceNote':'Published takeaway menu price; confirm current in-restaurant applicability.' if price!='?' else 'Priced by size or custom preparation in the source; confirm with restaurant.'})
add('Soups',2,'Aattinkal Soup|12;Chicken Cheriyulli Soup|12;Muringakkaya Soup|10;Choice of Cream Soup|12;Choice of Chinese Soup|12;Muringayila Soup|10')
add('Salads',2,'Garden Fresh Salad|9;Raw Mango Salad|12;Chef Special Salad|16;Caesar Salad|14;Chicken Hawaiian Salad|12;Chemmeen Thenga Manga Salad|18;Chicken Avocado Salad|16')
add('Starters',2,'Chicken Malabar Tawa|24;Chicken 65|16;Puliyinchi Lollipop|22;Honey Glazed Chicken|24;Dragon Chicken|20;Kottayam Beef Fry|14;Beef Kallil Chuttathu|26;Idiyirachi|18;Golden Fried Prawns|24;Chemmeen Malabar Tawa|30;Chemmeen Cheriyulli Fry|28;Koonthal Masala Fry|16;Crispy Fried Vegetables|14;Mushroom Pepper Salt|18;Crispy Fried Babycorn|18;Gobi 65|12')
add('Lathas Garden',3,'Nadan Veg Kuruma|12;Vendakka Mappas|14;Koonu Ulli Theeyal|18;Koonu Peera|18;Veg Kadai|14;Palak Paneer|16;Paneer Butter Masala|18')
add('Chicken varieties',3,'Malabar Kozhi Curry|16;Kadathanadan Kozhi Curry|20;Kozhi Varutharachathu|18;Kozhi Kurumulaku Curry|18;Kozhi Mappas|18;Kuttichira Kozhi Curry|18;Nadan Chicken Curry|18;Kozhi Mulakittathu|16')
add('Duck special',3,'Tharavu Roast|24;Tharavu Kurumulaku Curry|24;Tharavu Mappas|24;Tharavu Malliperalan|24')
add('Buffalo and beef',3,'Pothu Varattiyathu|18;Achayan Beef Curry|14;Pothu Kanthari Peralan|20;Pothu Idichularthiyathu|20;Pothum Koorkkayum|18;Pothu Kaya Curry|18;Pothu Kariveppila Sukka|20;Uruman Pothu Curry|18;Tharavadu Pothu Curry|24')
add('Mutton',3,'Aattirachi Vattichathu|28;Chinnakkada Mutton Curry|28;Aadu Chatti Curry|36;Mutton Chaps|28;Mutton Mappas|24;Mutton Cheriyulli Roast|28')
add('Seafood — priced by size',4,'Meen Manga Curry|?;Meen Inchi Curry|?;Meen Aviyal|?;Meen Nellikka Curry|?;Travancore Meen Curry|?;Angamali Meen Curry|?;Meen Paal Curry|?;Kuttanadan Chemmeen Curry|?;Chemmeen Manga Muringakka|?;Nadan Njandu Curry|?;Njandu Ghee Roast|?;Koonthal Masala / Roast|?;Koonthal Thoran|?;Kallumakkaya Fry|?;Karimeen Pollichathu|?;Karimeen Roast|?;Karimeen Fry|?')
add('Rice and pulao',4,'Ghee Rice|8;Biriyani Rice|8;Kashmiri Pulao|14;Veg Pulao|12;Thenga Choru and Beef|18;Erachi Choru|16;Palli Choru|16')
add('Fried rice and noodles',4,'Vegetable Fried Rice or Noodles|14;Egg Fried Rice or Noodles|16;Chicken Fried Rice or Noodles|18;Mixed Fried Rice or Noodles|22')
add("Chef Latha’s Special",5,"Kozhi Keman Pori|22;Kunjikozhi Nirachu Porichathu|38;Kozhi Idichu Ularthiyathu|26;Kozhi Kanthari / Kurumulaku Tawa|26;Latha's Chicken Fry|22;Kozhi Vellulli Fry|24;Kada Perattu|20;Kada Chathachu Porichathu|20;Pidiyum Kozhiyum|20;Mullapanthal Platter|35;Coco Chicken|28;Paalkappa — Chicken|20;Paalkappa — Beef|22;Paalkappa — Fish|24;Elaneer Chemmeen|42;Konju Tawa Masala|?;Kadal Koottu Kizhi|?;Kariveppila Konju|?;Chemmeen Korthathu|?;Koonthal Nirachu Porichathu|?;Meen Pachamanga Tawa|?;Meen Kanthari Tawa|?;Meen Kurumulaku Tawa|?;Meen Thavayil Chuttathu|?;Meen Kurumulaku Varuval|?;Meen Nirachu Porichathu|?;Meen Kariveppila|?;Meen Chuttarachathu|?;Meen Cheriyulli Varuval|?")
add('Meals',5,'Fish Curry Meals|10;Lathas Special Pothichoru|16;Lathas Special Mix Chattichoru|20')
add('Desserts',6,'Lathas Special Falooda|18;Normal Falooda|15;Gulab Jamun|6;Fresh Fruit Salad|10;Payasam of the Day|8;Elaneer Pudding|12;Lathas Special Aval Milk|16')
add('Charcoal and grills',6,'Lathas Special Chicken Charcoal|20;Choice of Fish Grill|?')
for i in items:
 if i['name'] in ['Kottayam Beef Fry','Achayan Beef Curry','Lathas Special Chicken Charcoal']:
  other={'Kottayam Beef Fry':24,'Achayan Beef Curry':26,'Lathas Special Chicken Charcoal':38}[i['name']];i.update(optionsRequireReview=True,priceOptions=[{'name':'First published portion; size unspecified','priceFils':i['priceFils']},{'name':'Second published portion; size unspecified','priceFils':other*100}]);i['priceNote']+=' Source lists two prices without portion labels.'
p=Path('data/prospects-100/official-menu-cards.json');rs=json.loads(p.read_text());rs=[r for r in rs if r['name']!="Chef Latha's Kitchen"];rs.append({'name':"Chef Latha's Kitchen",'sourceUrl':source,'status':'complete','sourceKind':'official-pdf-menu','items':items,'notes':'All food entries in the official seven-page takeaway PDF. Size-based and custom prices explicitly pending. Embedded dish photographs need individual crop and identity review.'});p.write_text(json.dumps(rs,ensure_ascii=False,indent=2));print('Chef Latha',len(items))
