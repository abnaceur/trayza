"""Import reviewed food-menu prices, retaining choices and set-menu pricing."""
import sys,json,re,unicodedata
from pathlib import Path
sys.path.insert(0,'.hall-tools/prospect-python');import pymupdf
source=next(r for r in json.load(open('data/prospects-100/benjarong-menu-pages.json')) if 'food' in r['url']);doc=pymupdf.open(source['asset']);items=[]
for index,page in enumerate(doc):
 if index<7 or index>15:continue
 lines=[unicodedata.normalize('NFKC',x.strip()) for x in page.get_text().splitlines() if re.search('[A-Za-z]',x) and not re.search('[\u0600-\u06ff\ufb50-\ufeff]',x) and not x.startswith('Please inform')];category=lines[0].title() if lines else 'Menu'
 for pos,line in enumerate(lines):
  m=re.fullmatch(r'(.+?),\s*aed\s*(\d+)(?:/AED\s*(\d+))?\s*',line,re.I)
  if not m:continue
  name,price,second=m.groups();desc=[]
  for l in lines[pos+1:]:
   if re.search(r'\baed\b',l,re.I) or l.isupper():break
   desc.append(l)
  # A following bare name belongs to a variant entry, not the preceding description.
  if name=='Gaeng Phed Ped Yang':desc=[desc[0]]
  items.append({'name':name,'category':category,'priceFils':int(price)*100,'description':' '.join(desc),'sourceUrl':source['url'],'imageUrl':None,'extraction':'reviewed-official-pdf','priceNote':'Includes service charge and tax.'+(f' Published alternative price: AED {second}; portion requires confirmation.' if second else ''),'optionsRequireReview':bool(second)})
variants=[('Soup','Tom Yum Soup',[('Prawns',80),('Seafood',66),('Chicken',55),('Vegetables',45)]),('Soup','Tom Kha',[('Prawns',80),('Seafood',66),('Chicken',55),('Vegetables',45)]),('Soup','Tom Jued Tao Hoo',[('Chicken',55),('Vegetables',40)]),('Curry','Gaeng Kiew Wan',[('Vegetable and Tofu',70),('King Prawns',145),('Chicken',85)]),('Curry','Gaeng Phed',[('Vegetable and Tofu',70),('King Prawns',145),('Chicken',85)]),('Curry','Panaeng',[('Vegetable and Tofu',70),('Beef',135),('Chicken',85)]),('Curry','Massaman',[('Vegetable and Tofu',70),('Beef',135),('Chicken',85)]),('From The Wok','Phad Kraprow',[('Vegetable and Tofu',70),('Chicken',95),('Beef',110),('Mixed seafood',105),('King Prawns',145)]),('From The Wok','Phad Med Ma Mueng',[('Beef',110),('Chicken',95),('King Prawns',145)]),('From The Wok','Phad Priew Waan',[('Vegetable and Tofu',70),('Chicken',85),('King Prawns',145)]),('Noodles And Rice','Phad Thai',[('Vegetable and Tofu',70),('Chicken',80),('Prawns',95)]),('Noodles And Rice','Kway Teow Tom Yum',[('Vegetable and Tofu',45),('Chicken',50),('Prawns',60)]),('Noodles And Rice','Phad Mhee Leung',[('Vegetable and Tofu',60),('Chicken',70),('Prawns',80)]),('Noodles And Rice','Khao Phad',[('Vegetable and Tofu',60),('Chicken',65),('Prawns',75)])]
for category,name,options in variants:items.append({'name':name,'category':category,'priceFils':min(p for _,p in options)*100,'priceOptions':[{'name':n,'priceFils':p*100} for n,p in options],'optionsRequireReview':True,'sourceUrl':source['url'],'imageUrl':None,'extraction':'reviewed-official-pdf-choices'})
items.append({'name':'Benjarong signature set menu','category':'Set menu','priceFils':22000,'description':'Multi-course signature set menu; restaurant source lists course choices.','sourceUrl':source['url'],'imageUrl':None,'extraction':'reviewed-official-pdf'})
assert len(items)==51,len(items)
out=json.load(open('data/prospects-100/official-menu-cards.json'));out=[r for r in out if r['name']!='Benjarong'];out.append({'name':'Benjarong','sourceUrl':source['url'],'sourceKind':'official-pdf','status':'partial','items':items,'notes':'Food menu reviewed; separate beverage document and embedded dish photos pending.'});Path('data/prospects-100/official-menu-cards.json').write_text(json.dumps(out,ensure_ascii=False,indent=2));print('Benjarong',len(items))
