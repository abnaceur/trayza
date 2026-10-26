import json,pathlib,shutil,csv
root=pathlib.Path('apps/backend/packages/api/private/hall-assets').resolve()
prod=pathlib.Path('/var/lib/docker/volumes/trayza-production_assets/_data')
plan=json.load(open('data/prospects-100/native-import/plan.json'))
assets=set();rows=[]
def collect(x):
 if isinstance(x,dict):
  for k,v in x.items():
   if isinstance(v,str) and v.startswith('prospects/') and not v.endswith('.json'):assets.add(v)
   else:collect(v)
 elif isinstance(x,list):
  for v in x:collect(v)
for r in plan['records']:
 p=root/'prospects/records'/ (r['id']+'.json');record=json.loads(p.read_text())
 native={k:r[k] for k in ['venue_id','vendor_id','seller_id','menuUrl','adminUrl']}
 native.update({'status':'imported','importedAt':'2026-10-23','orderingEnabled':False})
 record['nativeLocation']=native;p.write_text(json.dumps(record,indent=2,ensure_ascii=False)+'\n')
 for dest in [prod/'prospects/records'/p.name, prod/r['recordAsset']]:
  dest.parent.mkdir(parents=True,exist_ok=True);dest.write_text(p.read_text())
 rows.append({'name':r['name'],'research_id':r['id'],**native,'items':len(r['items']),'review_entries':len(r['imports'])})
 collect(record)
copied=0;missing=[]
for a in sorted(assets):
 source=(root/a).resolve()
 if not source.is_relative_to(root):raise ValueError(a)
 if not source.is_file():missing.append(a);continue
 dest=prod/a;dest.parent.mkdir(parents=True,exist_ok=True)
 if not dest.exists():shutil.copy2(source,dest);copied+=1
with open('data/prospects-100/native-restaurants.csv','w') as f:
 w=csv.DictWriter(f,fieldnames=list(rows[0]));w.writeheader();w.writerows(rows)
report={'restaurants':len(rows),'referencedAssets':len(assets),'copiedAssets':copied,'missingAssets':missing}
pathlib.Path('data/prospects-100/native-import/storage-validation.json').write_text(json.dumps(report,indent=2))
print(json.dumps({'restaurants':len(rows),'referencedAssets':len(assets),'copiedAssets':copied,'missingAssets':len(missing)}))
