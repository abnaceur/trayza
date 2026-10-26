"""Select published non-mall branches for researched brands whose original location lacked a verifiable menu."""
import sys,json,csv
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
sys.path.insert(0,str(Path(__file__).parent));from research import fetch,parse,ROOT
from bs4 import BeautifulSoup
selected={'Bait El Khetyar':(19587,'bait-elkhetyar-al-markaziyah'),'Al Sultan Restaurant and Grill':(49233,'al-sultan-restaurant-grills-al-dhafrah'),'Najd Palace':(645206,'najd-palace-restaurant-al-muntazah-khalifa-park'),'Dosa Diva':(749774,'dosa-diva-restaurant-tourist-club-area-al-zahiya'),'Ritaj Restaurant':(690501,'ritaj-restaurant-mussafah'),'Sangeetha Vegetarian Restaurant':(713383,'sangeetha-restaurant-muroor'),'Lebanese Mill':(32403,'lebanese-mill-cafeteria-and-restauranttourist-club-area-al-zahiya'),'Zahrat Lebnan':(7871,'zahrat-lebnan-al-muroor-tgo')}
research=json.load(open('data/prospects-100/research.json'));lookup={r['name']:r for r in research};delivery=json.load(open('data/prospects-100/delivery-menus.json'));audit=[]
def collect(pair):
 name,(ident,slug)=pair;url=f'https://www.talabat.com/uae/restaurant/{ident}/{slug}?aid=6485'
 meta,data=fetch(url,ROOT/lookup[name]['id']);soup=BeautifulSoup(data,'html.parser');state=json.loads(soup.find('script',id='__NEXT_DATA__').string)['props']['pageProps']['initialMenuState'];branch=state['restaurant'];assert branch['branchId']==ident
 assert not any(x in branch['branchName'].lower() for x in ['mall','dubai','sharjah','ajman'])
 assert 24.2<float(branch['latitude'])<24.6 and 54.2<float(branch['longitude'])<54.8
 items=parse(data,url)['items'];assert len(items)>10
 return {'name':name,'source':meta,'items':items,'branch':{k:branch.get(k) for k in ['name','branchName','branchId','areaName','latitude','longitude','logo']},'status':'selected-non-mall-branch'}
with ThreadPoolExecutor(max_workers=4) as pool:
 futures=[(name,pool.submit(collect,(name,val))) for name,val in selected.items()]
 for name,f in futures:
  try:
   d=f.result();r=lookup[name];old={k:r[k] for k in ['location','sourceUrl','phone','locationEvidence']};url=d['source']['url'];r['location']=d['branch']['areaName']+', Abu Dhabi';r['sourceUrl']=url;r['phone']='';r['contacts']=[];r['locationEvidence']={'url':url,'address':r['location'],'type':'published-branch-location','mall':False,'coordinates':{k:d['branch'][k] for k in ['latitude','longitude']}};r['sources'].append(d['source']);r['menuSources'].append({'url':url,'label':'Selected non-mall branch menu'});r['previousBranchResearch']=old;r['selectedBranch']=d['branch'];delivery=[x for x in delivery if x['name']!=name]+[d];audit.append({'name':name,'previous':old,'selected':d['branch'],'sourceUrl':url});print(name,len(d['items']),d['branch']['branchName'],flush=True)
  except Exception as e:print(name,'FAILED',str(e),flush=True)
Path('data/prospects-100/research.json').write_text(json.dumps(research,ensure_ascii=False,indent=2));Path('data/prospects-100/delivery-menus.json').write_text(json.dumps(delivery,ensure_ascii=False,indent=2));Path('data/prospects-100/branch-selection-audit.json').write_text(json.dumps(audit,ensure_ascii=False,indent=2))
p=Path('data/prospects-100/candidates.tsv');rows=list(csv.DictReader(p.open(),delimiter='\t'))
for row in rows:
 if row['name'] in {a['name'] for a in audit}:
  for k in ['location','sourceUrl','phone']:row[k]=lookup[row['name']][k]
with p.open('w') as f:w=csv.DictWriter(f,fieldnames=list(rows[0]),delimiter='\t');w.writeheader();w.writerows(rows)
