"""Assemble reviewable prospect packages from final, verified record assets."""
import json,zipfile,datetime
from pathlib import Path
root=Path('apps/backend/packages/api/private/hall-assets');manifest=json.load(open('data/prospects-100/manifest.json'));directory=root/'prospects/sales-packages';directory.mkdir(exist_ok=True);pack=[]
for row in manifest['restaurants']:
 p=root/'prospects/records'/str(row['id']+'.json');r=json.loads(p.read_text());assets=[]
 for design,q in r['qr'].items():
  for fmt,ext in [('png','png'),('svg','svg'),('a6Pdf','pdf'),('a5Pdf','pdf'),('sharing','png')]:assets.append({'design':design,'format':fmt,'asset':q[fmt],'downloadUrl':r['previewUrl']+'/assets/'+design+'/'+fmt+'.'+ext})
 package={'restaurant':r['name'],'id':r['id'],'previewUrl':r['previewUrl'],'location':r['location'],'contacts':r['contacts'],'menu':r['menu'],'products':len(r['products']),'originalImages':sum(p['image']['status']=='draft-original' for p in r['products']),'imageFlags':[{'productId':p['id'],'name':p['name'],'reason':p['image']['reason']} for p in r['products'] if p['image']['status']=='flagged'],'priceConfirmations':[{'productId':p['id'],'name':p['name'],'sourceUrl':p['sourceUrl']} for p in r['products'] if p['priceFils'] is None],'readiness':r['readiness'],'assets':assets,'restaurantApproval':'pending','outreachSent':False,'preparedAt':datetime.datetime.now(datetime.timezone.utc).isoformat()};dest=directory/(r['id']+'.json');dest.write_text(json.dumps(package,ensure_ascii=False,indent=2));r['demoPackage']={'asset':str(dest.relative_to(root)),'previewUrl':r['previewUrl'],'assets':assets,'status':'draft-pending-restaurant-approval'};p.write_text(json.dumps(r,ensure_ascii=False,indent=2));pack.append(package)
archive=Path('data/prospects-100/sales-demo-package.zip')
with zipfile.ZipFile(archive,'w',compression=zipfile.ZIP_DEFLATED,compresslevel=3) as z:
 z.write('data/prospects-100/restaurants.csv','restaurants.csv');z.write('data/prospects-100/manifest.json','review-report.json');z.write('data/prospects-100/restaurant-confirmation-queue.json','restaurant-confirmation-queue.json')
 for p in pack:
  z.write(directory/(p['id']+'.json'),p['id']+'/review.json')
  for a in p['assets']:z.write(root/a['asset'],p['id']+'/'+a['design']+'/'+Path(a['asset']).name)
print('Packages',len(pack),'QR files',sum(len(p['assets']) for p in pack),'archive MB',round(archive.stat().st_size/1024**2,1))
