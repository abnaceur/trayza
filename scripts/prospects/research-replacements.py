"""Research alternate non-mall prospects without changing the active set until evidence is checked."""
import sys,json
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
sys.path.insert(0,'scripts/prospects');from research import fetch,parse,slug,ROOT,BeautifulSoup
selected=[('Hankook Korean Restaurant',762924,'hankook-korean-restaurant-al-nahyan'),('Kabab Erbil Iraqi Restaurant',793128,'kabab-erbil-iraqi-restaurant-al-hosn'),('Sofra Istanbul Restaurant',30314,'sofra-istanbul-restaurant-al-dafrah')]
selected.extend([('Manna Land Korean Restaurant',33612,'manna-land-korean-restaurant-abu-dhabial-nahyan'),('Dubai Special Kabab Grills',35653,'dubai-special-kabab-grills-al-dafrah')])
selected.extend([('Puso Pinoy Restaurant',770648,'puso-pinoy-restaurant-al-dafrah'),('Cha Sha Restaurant',735100,'cha-sha-restaurant-al-khalidiyah'),('Malabar Palace Restaurant',613416,'malabar-palace-restaurant-al-nahyan'),('Fakharh W Nar Restaurant',656802,'fakharh-w-nar-restaurant-al-khalidiyah'),('Qasmieh Al Fawal',725879,'qasmieh-al-fawal-al-khalidiyah')])
selected.extend([
('Aroy Dee Thai Restaurant',691283,'aroy-dee-thai-restaurant-tourist-club-area-al-zahiya'),
('KYOKO Japanese & Thai',757918,'kyoko-japanese-thai-al-nahyan'),
('Napo Pizzeria',50979,'napo-pizzeria-khor-al-bateen'),
('Vansha Ghar Restaurant',653287,'vansha-ghar-restaurant-al-markaziyah'),
('KAIZU',776516,'kaizu-al-mina'),
('Khuttar Al Iraqi Restaurant',766880,'khuttar-al-iraqi-restaurant-al-zafranah'),
('Shawarma Al Emprator',776521,'shawarma-al-emprator-al-nahyan'),
('Crunch & Munch Cafe',683759,'crunch-munch-cafe-al-khalidiyah'),
('Diet Delight Restaurant',717323,'diet-delight-restaurant-al-muntazah'),
('Salam Bombay',687697,'salam-bombay-madinat-zayed'),
('Graze Brgr',1110989,'graze-brgr-al-dafrah'),
('DOODI RESTAURANT',787699,'doodi-restaurant-al-nahyan'),
('Tea Talk Session Cafeteria',601373,'tea-talk-session-cafeteria-al-hosn'),
('Bake & Take Pastries',3998,'bake-take-pastries-al-nahyan')])
cached={r['name']:r for r in json.load(open('data/prospects-100/alternate-branch-menus.json'))}
def work(t):
 name,ident,part=t
 if name in cached:return cached[name]
 directory=ROOT/slug(name);directory.mkdir(exist_ok=True);url=f'https://www.talabat.com/uae/restaurant/{ident}/{part}?aid=6484';meta,data=fetch(url,directory);p=parse(data,url);state=json.loads(BeautifulSoup(data,'html.parser').find('script',id='__NEXT_DATA__').string)['props']['pageProps']['initialMenuState'];b=state['restaurant'];assert b['branchId']==ident;assert 24.2<float(b['latitude'])<24.6 and 54.2<float(b['longitude'])<54.8;assert 'mall' not in b['branchName'].lower();assert len(p['items'])>10
 return {'name':name,'source':meta,'items':p['items'],'branch':{k:b.get(k) for k in ['name','branchName','branchId','areaName','latitude','longitude','logo']},'status':'delivery-menu-branch-review'}
with ThreadPoolExecutor(max_workers=3) as pool:results=list(pool.map(work,selected))
Path('data/prospects-100/alternate-branch-menus.json').write_text(json.dumps(results,ensure_ascii=False,indent=2))
for r in results:print(r['name'],len(r['items']),r['branch'])
