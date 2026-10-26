"""Import inspected official 2026 a-la-carte and dessert PDFs, retaining source prices."""
import json,re
from pathlib import Path
sources=json.loads(Path('data/prospects-100/cafe-milano-menu-pages.json').read_text())
categories={'CRUDI','ANTIPASTI','INSALATE','LE NOSTRE PASTE','RISOTTI','PESCE','CARNE','SIDES','PIZZE','DESSERT E FORMAGGI','COFFEE','FINE TEA SELECTION'}
items=[]
for source in sources:
 lines=[' '.join(l.split()) for l in Path(source['asset']+'.txt').read_text().splitlines() if l.strip()]
 category='Menu';i=0
 while i<len(lines):
  line=lines[i]
  if line in categories:category=line;i+=1;continue
  match=re.fullmatch(r'(.+?)\s+(\d{2,3})',line)
  if match and len(match[1])>3 and match[1].isupper():name,price=match.groups()
  elif i+1<len(lines) and re.fullmatch(r'\d{2,3}',lines[i+1]) and line.isupper() and len(line)>3:
   name,price=line,lines[i+1];i+=1
  else:i+=1;continue
  # Side choices form one priced entry across two text lines; retain exact published choices.
  if name.startswith('MASHED POTATO'):name='Side selection';description='Grilled seasonal vegetables / roasted baby potatoes / spinach with garlic and chili pepper / mashed potato / French fries'
  else:
   desc=[];j=i+1
   while j<len(lines) and lines[j] not in categories and not re.fullmatch(r'(?:[A-Z]{1,3}|SO2)(?:\s+(?:[A-Z]{1,3}|SO2))*',lines[j]) and not re.search(r'\s\d{2,3}$',lines[j]) and not (j+1<len(lines) and re.fullmatch(r'\d{2,3}',lines[j+1])) and not lines[j].startswith(('All prices','*Our')):
    desc.append(lines[j]);j+=1
   description=' '.join(desc)
  items.append({'name':name,'priceFils':int(price)*100,'category':category.title(),'description':description,'sourceUrl':source['url'],'imageUrl':None,'extraction':'reviewed-official-pdf','priceNote':'Includes applicable service charges and taxes.'});i+=1
assert len(items)==75, len(items)
out=json.loads(Path('data/prospects-100/official-menu-cards.json').read_text());out=[r for r in out if r['name']!='Cafe Milano'];out.append({'name':'Cafe Milano','sourceUrl':'https://www.cafemilano.ae/','sourceKind':'official-pdf','status':'partial','items':items,'notes':'2026 a-la-carte, dessert, coffee and tea imported; changing business lunch and dinner special menus pending.'});Path('data/prospects-100/official-menu-cards.json').write_text(json.dumps(out,ensure_ascii=False,indent=2));print('Cafe Milano',len(items))
