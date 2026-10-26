import sys,json
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
sys.path.insert(0,str(Path(__file__).parent));from research import fetch,parse,ROOT
sources={'Raclette Brasserie and Cafe':['https://menu.raclette.ae/','https://linktr.ee/racletteuae'],'Pak Dastarkhan':['https://pakdastarkhan.ae/menu'],'Byblos Sur Mer':['https://abudhabi.intercontinental.com/uploads/abudhabi/Dine/Byblos_Sur_Mer/Byblos%20Sur%20Mer%20Menu_Feb_2024.pdf'],'Li Beirut':['https://assets.hiltonstatic.com/images/v1628516678/dx/wp/conradabudhabi/media-library/Li-Beirut-Food-Menu-QR-EN-FINAL-ua/Li-Beirut-Food-Menu-QR-EN-FINAL-ua.pdf'],'NIRI':['https://www.nirirestaurant.com/'],'Bait El Khetyar':['https://www.talabat.com/uae/restaurant/19587/bait-elkhetyar-al-markaziyah?aid=1468']}
lookup={r['name']:r for r in json.load(open('data/prospects-100/research.json'))}
def collect(args):
 name,url=args
 try:
  meta,data=fetch(url,ROOT/lookup[name]['id']);p=parse(data,url) if meta['format']!='pdf' else {};return {'name':name,'source':meta,**p}
 except Exception as e:return {'name':name,'url':url,'error':str(e)}
with ThreadPoolExecutor(max_workers=5) as pool:results=list(pool.map(collect,[(n,u) for n,urls in sources.items() for u in urls]))
Path('data/prospects-100/followup-pages-round3.json').write_text(json.dumps(results,ensure_ascii=False,indent=2))
for r in results:print(r['name'],r.get('source',{}).get('url'),len(r.get('items',[])),r.get('error',''),[a for a in r.get('links',[]) if any(x in (a['url']+' '+a['label']).lower() for x in ['menu','.pdf','heyzine'])][:12])
