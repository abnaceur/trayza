import json,re
from pathlib import Path
from urllib.parse import unquote
root=Path('apps/backend/packages/api/private/hall-assets/prospects/records');audit=[];researchPath=Path('data/prospects-100/research.json');research=json.loads(researchPath.read_text());special={'cafe-milano':('+97123332630','https://www.cafemilano.ae/'),'xoxo-restaurant-cafe':('+971500000000','https://xoxorestaurantcafe.com/')}
for f in root.glob('*.json'):
 r=json.loads(f.read_text());phones=[c for c in r['contacts'] if c['kind']=='phone'];other=[c for c in r['contacts'] if c['kind']!='phone'];selected=[]
 if r['id'] in special:
  value,url=special[r['id']];selected=[{'kind':'phone','value':value,'sourceUrl':url,'verification':'Current restaurant website reservation number; not called'}]
 elif phones:
  original=phones[0];value=unquote(original['value']);value=re.sub(r'[^+0-9]','',value)
  if value.startswith('00971'):value='+'+value[2:]
  elif value.startswith('971'):value='+'+value
  elif value.startswith('0'):value='+971'+value[1:]
  assert re.fullmatch(r'(?:\+971(?:[234679]\d{7}|5\d{8})|600\d{6}|800\d{3,8})',value),(r['name'],value)
  selected=[{**original,'value':value,'verification':original.get('verification','Published business contact; not called')}]
 r['contacts']=selected+other;f.write_text(json.dumps(r,ensure_ascii=False,indent=2));source=next(x for x in research if x['id']==r['id']);source['phone']=None;source['contacts']=r['contacts'];audit.append({'id':r['id'],'publishedContacts':r['contacts'],'rawDiscoveredPhoneCandidates':phones,'selectionRule':'Retain the researched primary business number; normalize URI escapes and punctuation. Quarantine additional scraped numbers because they may be templates or other branches.'})
researchPath.write_text(json.dumps(research,ensure_ascii=False,indent=2));Path('data/prospects-100/contact-review.json').write_text(json.dumps(audit,ensure_ascii=False,indent=2));print('Contacts reviewed',len(audit))
