"""Import public delivery-menu snapshots only for explicitly selected brand/branch ids."""
import json, re, sys
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path
sys.path.insert(0,str(Path(__file__).parent))
from research import fetch,parse,ROOT
# IDs were selected from source searches; no mall branches or unrelated search hits.
selected={'Al Afiya Maghribi':46998,'The Corner Spoon':759392,"Nolu's":709766,'Otantik':702748,'Chaat Chaska':699511,'Sarap ng Kusina':643462,'Mosaic Restaurant':48810,'West to West Kitchen':605697,'Shawaya Hub':782480,'Bu Tafish':662064,"Pho'7":745780,'Saisho Sushi':707526,'Seafood Express':713533,'FRISPY':682001,'Sajway':675926,'Chagh Kabab':19361,'The Skewers':693546,'Sushi Story':9056,'A Food Fair':727819,'Beijing Restaurant':694174,'Al Farah':658092,'Najd Palace':645206,'Saudi Kitchen':668369,"Yadoo's House":51181,'Off The Hook':18746,'Teatro':727231,'Villa Mamas':639548,'Otoro':741651,'Meylas':33511,'Desert Lotus':22156,'Simply Thai':722018,'Hatay Turkish Restaurant':720975,'Tikka Tonight':703798,'Mukbang Shows':655663}
records=json.loads(Path('data/prospects-100/research.json').read_text());search=json.loads(Path('data/prospects-100/menu-search.json').read_text());lookup={r['name']:r for r in records}
def collect(entry):
    name=entry['name']; ident=selected.get(name)
    if not ident:return None
    url=next((u for u in entry['urls'] if f'/restaurant/{ident}/' in u),None)
    if not url:return None
    r=lookup[name];directory=ROOT/r['id'];directory.mkdir(parents=True,exist_ok=True)
    try:
        meta,data=fetch(url,directory);p=parse(data,url)
        from bs4 import BeautifulSoup
        soup=BeautifulSoup(data,'html.parser');state=json.loads(soup.find('script',id='__NEXT_DATA__').string)['props']['pageProps']['initialMenuState'];restaurant=state['restaurant']
        if restaurant['branchId']!=ident:raise ValueError('Branch id mismatch')
        return {'name':name,'source':meta,'items':p['items'],'branch':{k:restaurant.get(k) for k in ['name','branchName','branchId','areaName','latitude','longitude','logo']},'status':'delivery-menu-branch-review'}
    except Exception as e:return {'name':name,'error':str(e)[:250],'url':url}
results=[]
with ThreadPoolExecutor(max_workers=5) as pool:
    for r in pool.map(collect,search):
        if r:
            results.append(r);print(r['name'],len(r.get('items',[])),r.get('error',''),flush=True)
Path('data/prospects-100/delivery-menus.json').write_text(json.dumps(results,ensure_ascii=False,indent=2))
