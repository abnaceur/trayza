import csv,json
from pathlib import Path
sources=[r['source'] for r in json.load(open('data/prospects-100/image-menu-pages-round8.json')) if r['name']=='Ghee Rice'];items=[]
for r in csv.DictReader(open('data/prospects-100/ghee-rice-reviewed.tsv'),delimiter='\t'):
 prices=[int(p)*100 for p in r['prices'].split('/') if p];options=r['options'].split('/') if r['options'] else []
 item={'name':r['name'],'category':r['category'],'priceFils':min(prices) if prices else None,'description':'','sourceUrl':sources[int(r['page'])-1]['url'],'imageUrl':None,'extraction':'visually-reviewed-official-menu-image','optionsRequireReview':len(prices)>1,'priceNote':''}
 if len(prices)>1:
  if options:assert len(options)==len(prices);item['priceOptions']=[{'name':n,'priceFils':p} for n,p in zip(options,prices)]
  else:item['priceNote']='Source lists AED '+r['prices']+'; option or portion mapping requires restaurant confirmation.'
 if not prices:item['priceNote']='As per size; confirm price with restaurant.'
 if r['category']=='Express Lunch':item['priceNote']='Weekdays only, 12:00–15:30.'
 if 'Bamboo' in r['name']:item['priceNote']='Dine-in only.'
 if 'Kalumakaya' in r['name']:item['priceNote']='Seasonal.'
 items.append(item)
p=Path('data/prospects-100/official-menu-cards.json');rows=json.loads(p.read_text());rows=[r for r in rows if r['name']!='Ghee Rice'];rows.append({'name':'Ghee Rice','sourceUrl':'https://gheerice.com/menu-2/','sourceKind':'official-menu-images','status':'complete','items':items,'notes':'All eight published menu pages visually transcribed. Unlabelled price variants remain explicitly flagged; background photographs are not treated as dish-specific references.'});p.write_text(json.dumps(rows,ensure_ascii=False,indent=2));print('Ghee Rice',len(items))
