import json
from pathlib import Path
source=json.load(open('data/prospects-100/asia-asia-menu-pages.json'))[1]['url'];items=[]
def add(cat,rows):
 for row in rows.split(';'):
  name,g,b=row.rsplit('|',2);items.append({'name':name,'category':cat,'priceFils':int(g)*100,'priceOptions':[{'name':'Glass','priceFils':int(g)*100},{'name':'Bottle','priceFils':int(b)*100}],'optionsRequireReview':True,'priceNote':'Choose serving. Includes 5% VAT.','sourceUrl':source+'#page=4','imageUrl':None,'extraction':'visually-reviewed-official-wine-table'})
add('Sparkling wine','Da Luca Sparkling Rosé, Veneto|55|320;Da Luca Prosecco DOC, Veneto|60|350')
add('Champagne','Laurent Perrier La Cuvée Brut NV|130|770')
add('White wine','Pinot Grigio Andes Soul, Argento, Mendoza, Argentina|55|265;Gavi La Luciana, Araldica, Piemonte, Italy|60|290;Sauvignon Blanc Waipara Hills, Marlborough, New Zealand|70|340;Riesling The Y Series, Yalumba, Barossa, Australia|75|365')
add('Rosé wine','Pink As Flamingos, Adria Vini, Piedmont, Italy|55|265;Romance, Méditerranée, France|65|315;Esprit De Gassier, Côtes de Provence, France|75|365')
add('Red wine','Merlot-Cabernet Le Grand Chapelain, Antoine Moueix, Bordeaux, France|55|265;Sangiovese Chianti Vernaiolo DOCG, Rocca delle Macìe, Toscana, Italy|60|290;Pinot Noir Opawa, Marlborough, New Zealand|70|340;Merlot Lapostolle Grand Selection, Rapel Valley, Chile|75|365')
for n,g,c,b in [('Gekkeikan Tokusen Honjozo',55,105,920),('Gekkeikan Junmai',65,125,1050),('Imada Moon on the Water Junmai Ginjo',75,145,495),('Dassai 45 Junmai Daiginjo',150,290,1040)]:items.append({'name':n,'category':'Sake','priceFils':g*100,'priceOptions':[{'name':'Glass — 100 ml','priceFils':g*100},{'name':'Carafe — 200 ml','priceFils':c*100},{'name':'Bottle','priceFils':b*100}],'optionsRequireReview':True,'priceNote':'Choose serving. Includes 5% VAT.','sourceUrl':source+'#page=4','imageUrl':None,'extraction':'visually-reviewed-official-sake-table'})
p=Path('data/prospects-100/official-menu-cards.json');rs=json.loads(p.read_text());r=next(r for r in rs if r['name']=='Asia Asia');r['items']=[i for i in r['items'] if i.get('extraction') not in ['visually-reviewed-official-wine-table','visually-reviewed-official-sake-table']]+items;r.update(status='complete',notes='Official Abu Dhabi food and drinks menus; all 18 wine/sake rows and published serving sizes visually verified.');p.write_text(json.dumps(rs,ensure_ascii=False,indent=2));print('Asia Asia',len(r['items']))
