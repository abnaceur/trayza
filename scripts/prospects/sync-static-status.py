"""Update review text in exported demos without changing the visually validated menu layout."""
import sys,json,os
from pathlib import Path
sys.path.insert(0,'.hall-tools/prospect-python');from bs4 import BeautifulSoup
root=Path('apps/backend/packages/api/private/hall-assets');out=root/'prospects/demo-export/prospects';records=[json.loads(p.read_text()) for p in (root/'prospects/records').glob('*.json')]
def save(p,s):
 temporary=p.with_suffix('.tmp');temporary.write_text(str(s));os.replace(temporary,p)
for r in records:
 p=out/r['id']/'index.html';s=BeautifulSoup(p.read_text(),'html.parser');d=next(d for d in s.select('details') if d.summary.get_text()=='Demonstration review status');ul=d.find('ul');ul.clear()
 for blocker in r['readiness']['blockers']:
  li=s.new_tag('li');li.string=blocker.replace('-',' ');ul.append(li)
 if not r['readiness']['blockers']:
  li=s.new_tag('li');li.string='Presentation checks passed. Restaurant approval remains pending.';ul.append(li)
 save(p,s)
p=out/'index.html';s=BeautifulSoup(p.read_text(),'html.parser')
for r in records:
 a=s.find('a',href='/prospects/'+r['id']);span=a.find_all('span')[-1];span.string=str(len(r['products']))+' imported items · '+('Presentation ready' if r['readiness']['presentationReady'] else 'Restaurant details pending')
save(p,s)
Path('data/prospects-100/static-export.json').write_text(json.dumps({'directory':str(out.parent.resolve()),'pages':[{'id':r['id'],'products':len(r['products']),'bytes':(out/r['id']/'index.html').stat().st_size} for r in records],'collectionPage':True,'scriptsIncluded':False,'orderingEnabled':False,'statusSynced':True},indent=2));print('Updated review status for',len(records),'demos')
