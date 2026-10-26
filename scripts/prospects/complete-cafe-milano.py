import json,re
from pathlib import Path
p=Path('data/prospects-100/official-menu-cards.json');rows=json.loads(p.read_text());r=next(r for r in rows if r['name']=='Cafe Milano');sources=json.load(open('data/prospects-100/cafe-milano-specials.json'))
r['items']=[i for i in r['items'] if not i.get('extraction','').startswith('official-special')]
def add(name,price,category,description,source,note):
 r['items'].append(dict(name=name,priceFils=price*100,category=category,description=description,sourceUrl=source['url'],imageUrl=None,extraction='official-special-menu',priceNote=note))
s=sources[1];lines=[l.strip() for l in Path(s['asset']+'.txt').read_text().splitlines() if l.strip()];pending=''
for i,line in enumerate(lines):
 m=re.fullmatch(r'(.+?)\s+(\d{2,3})',line)
 if m:
  add((pending+' '+m[1]).strip(),int(m[2]),'Special additions — 22 October 2026',lines[i+1],s,'Dated restaurant menu; availability needs confirmation. Includes applicable service charges and taxes.');pending=''
 elif line.startswith('RISOTTO BIANCO'):pending=line
s=sources[0];text=Path(s['asset']+'.txt').read_text();desc=text[text.index('STARTER'):text.index('Abu Dhabi')];desc=' '.join(desc.split())
for name,price in [('Business lunch — two courses',175),('Business lunch — three courses',195)]:add(name,price,'Business lunch — 23 October 2026',desc,s,'Excludes beverages. Includes applicable service charges and taxes. Choices are part of the set menu, not separately priced.')
s=sources[2];text=Path(s['asset']+'.txt').read_text();desc=' '.join(text[text.index('SOUP AND SALAD'):text.index('AED 195')].split());add('L’Italia in Tavola — weekend Italian feast',195,'Weekend set menu',desc,s,'Per person, excluding beverages. Saturday and Sunday 12pm–4pm; confirm availability. Courses are included in this set menu.')
r.update(status='complete',notes='All five currently linked official menus imported: 2026 a-la-carte, dessert, 23 October business lunch, 22 October dinner specials, and weekend set menu. Dated specials require restaurant confirmation.',supplementarySources=sources)
assert len(r['items'])==85,len(r['items']);p.write_text(json.dumps(rows,ensure_ascii=False,indent=2));print('Cafe Milano',len(r['items']))
