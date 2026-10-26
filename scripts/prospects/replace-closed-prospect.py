import sys,json,csv
from pathlib import Path
sys.path.insert(0,'scripts/prospects');from research import fetch,parse,slug,ROOT,NOW,BeautifulSoup
name='Golden Spoon Vegetarian Restaurant';ident=slug(name);directory=ROOT/ident;directory.mkdir(exist_ok=True)
url='https://www.talabat.com/uae/restaurant/749839/golden-spoon-vegetarian-restaurant-al-manhal?aid=1457';meta,data=fetch(url,directory);p=parse(data,url);state=json.loads(BeautifulSoup(data,'html.parser').find('script',id='__NEXT_DATA__').string)['props']['pageProps']['initialMenuState'];restaurant=state['restaurant']
if restaurant['branchId']!=749839 or len(p['items'])<20:raise ValueError('Menu/branch not verified')
row={'name':name,'location':'Al Ghishabi Street, Madinat Zayed, Abu Dhabi','sourceUrl':'https://www.bestbitesuae.com/restaurants/golden-spoon','phone':'+971500000000','cuisine':'Indian vegetarian'}
r={**row,'id':ident,'researchedAt':NOW,'locationEvidence':{'url':row['sourceUrl'],'address':row['location'],'type':'published-location','mall':False},'sources':[meta],'menuSources':[{'url':url,'label':'Published branch menu'}],'items':[],'contacts':[],'imageReferences':[],'errors':[],'brandColors':[]}
research=Path('data/prospects-100/research.json');rs=json.loads(research.read_text());rs=[x for x in rs if x['name'] not in ['Cipriani Yas Island',name]]+[r];assert len(rs)==100;research.write_text(json.dumps(sorted(rs,key=lambda r:r['id']),ensure_ascii=False,indent=2))
f=Path('data/prospects-100/candidates.tsv');rows=list(csv.DictReader(f.open(),delimiter='\t'));rows=[row if x['name']=='Cipriani Yas Island' else x for x in rows]
with f.open('w') as stream:
 w=csv.DictWriter(stream,fieldnames=list(row),delimiter='\t');w.writeheader();w.writerows(rows)
f=Path('data/prospects-100/delivery-menus.json');ds=json.loads(f.read_text());ds=[x for x in ds if x['name']!=name];ds.append({'name':name,'source':meta,'items':p['items'],'branch':{k:restaurant.get(k) for k in ['name','branchName','branchId','areaName','latitude','longitude','logo']},'status':'delivery-menu-branch-review'});f.write_text(json.dumps(ds,ensure_ascii=False,indent=2))
f=Path('data/prospects-100/exclusions.json');ex=json.loads(f.read_text());ex.append({'name':'Cipriani Yas Island','reason':'Official website announces closure from 1 March 2025; replacement is Golden Spoon on Al Ghishabi Street','sourceUrl':'https://ciprianiyasisland.com/'});f.write_text(json.dumps(ex,indent=2))
f=ROOT.parent/'records/cipriani-yas-island.json';archive=ROOT.parent/'excluded';archive.mkdir(exist_ok=True)
if f.exists():f.rename(archive/f.name)
print(name,len(p['items']),restaurant['latitude'],restaurant['longitude'])
