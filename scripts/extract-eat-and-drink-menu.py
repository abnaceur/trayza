"""Extract (never invent) menu facts and original-resolution PDF photos.
Requires: pip install pymupdf pillow. Run from the repository root.
Rectangles in the reviewed TSV refer to a page scaled to 1800px height.
"""
from pathlib import Path
from decimal import Decimal
from io import BytesIO
import hashlib, json, uuid
import pymupdf
from PIL import Image, ImageOps

ROOT = Path(__file__).resolve().parents[1]
DEST = ROOT / 'data/eat-and-drink'
PDF = ROOT / 'restaruents-list/CamScanner 13-10-2026 21.54.pdf'
CATEGORIES = [
 ('LEBANESE MIX GRILL PLATTER','مشاوي لبنانية مشكلة',1,5),
 ('LEBANESE GRILL SPECIAL','مشاوي لبنانية خاصة',6,17),
 ('OUR SPECIAL','أطباقنا الخاصة',18,23),
 ('STARTERS & SALADS','مقبلات وسلطات',24,41),
 ('BIRYANI','برياني',42,53), ('SHAWARMA','شاورما',54,64),
 ('CHINESE STARTERS','مقبلات صينية',65,74), ('SOUP SPECIAL','شوربات خاصة',75,83),
 ('CHINESE CHICKEN & BEEF','دجاج ولحم بقر صيني',84,95),
 ('CHINESE SEAFOOD & VEGETABLES','مأكولات بحرية وخضروات صينية',96,108),
 ('FRIED RICE & NOODLES','أرز مقلي ومكرونة',109,117),
 ('BURGER SANDWICHES','سندويتشات برجر',118,136),
 ('COMBO SANDWICHES','سندويتشات كومبو',137,153),
 ('CLUB SANDWICHES','سندويتشات كلوب',154,167),
 ('PORATTA SANDWICHES','سندويتشات براتا',168,182),
 ('WRAP SANDWICHES','سندويتشات راب',183,195),
 ('SANDWICHES','سندويتشات',196,212), ('GRILL SANDWICHES','سندويتشات مشاوي',213,217),
 ('SANDWICHES','سندويتشات',218,221),
 ('FRESH JUICES','عصائر طازجة',222,244), ('SPECIAL MIX JUICES','عصائر مشكلة خاصة',245,260),
 ('CRUSH MILK','ميلك شيك',261,267), ('FRESH COMBO — NO ICE, NO SUGAR','عصائر مشكلة — بدون ثلج وبدون سكر',268,271),
 ('MOJITO','موهيتو',272,281), ('FALOODA','فالودة',282,287), ('BRICKS','بريكس',288,297),
 ('INDIAN CURRY — CHICKEN','كاري هندي — دجاج',298,318),
 ('INDIAN CURRY — MUTTON, BEEF, SEAFOOD','كاري هندي — لحم ومأكولات بحرية',319,335),
 ('INDIAN CURRY — VEGETABLES','كاري هندي — خضار',336,355),
 ('BREAKFAST','فطور',356,364), ('TANDOOR','تندور',365,369), ('EGG ROAST','بيض روست',370,370),
]
# Shared headings retain separate positions where the printed menu divides them.
categories=[dict(id=f'eat_category_{i+1:02}',name=n,nameAr=a,position=i) for i,(n,a,_,_) in enumerate(CATEGORIES)]
doc=pymupdf.open(PDF)
(DEST/'images').mkdir(exist_ok=True)
(DEST/'pages').mkdir(exist_ok=True)
items=[]; assets={}; renders={}; photo_keys={}
for line in (DEST/'menu.tsv').read_text().splitlines():
 if not line or line.startswith('#'): continue
 page,num,name,ar,prices,rect=line.split('|'); page=int(page); num=int(num)
 category=next(categories[i]['id'] for i,(_,_,first,last) in enumerate(CATEGORIES) if first<=num<=last)
 options=[]
 for i,part in enumerate(prices.split(';')):
  label,price=part.rsplit('=',1) if '=' in part else (f'Option {i+1}',part)
  value=None if price in ('?','ASP') else int(Decimal(price)*100)
  options.append(dict(id=f'option_{i+1}',name=label,priceFils=value,printedPrice=price))
 reason=[]
 if any(o['priceFils'] is None for o in options): reason.append('Price redacted, cropped or ASP (no numeric price supplied)')
 if name.startswith('['): reason.append('English name redacted, cropped or obscured')
 image=None
 if rect:
  key=(page,rect)
  if key not in photo_keys:
   if page not in renders:
    p=doc[page-1]
    # 300dpi maintains the full detail in the embedded scan. No AI replacement.
    im=Image.open(BytesIO(p.get_pixmap(dpi=300).tobytes('png'))).convert('RGB')
    if page==24: im=im.transpose(Image.Transpose.ROTATE_180)
    renders[page]=im
    im.thumbnail((1272,1800))
    im.save(DEST/'pages'/f'page-{page:02}.jpg',quality=95)
    # Restore render after saving review page; crops use the native 300dpi output.
    im=Image.open(BytesIO(p.get_pixmap(dpi=300).tobytes('png'))).convert('RGB')
    if page==24: im=im.transpose(Image.Transpose.ROTATE_180)
    renders[page]=im
   im=renders[page]; factor=im.height/1800
   box=tuple(round(int(v)*factor) for v in rect.split(','))
   photo=im.crop(box)
   storage=str(uuid.uuid5(uuid.NAMESPACE_URL,f'eat-and-drink:original:{page}:{rect}'))+'.webp'
   photo.save(DEST/'images'/storage,'WEBP',quality=95)
   raw=(DEST/'images'/storage).read_bytes()
   asset=dict(id='hfa_eat_'+str(num).zfill(3),storageKey=storage,sha256=hashlib.sha256(raw).hexdigest(),bytes=len(raw),width=photo.width,height=photo.height,page=page,rectangle=rect,kind='extracted-original')
   assets[storage]=asset;photo_keys[key]=storage
  image=photo_keys[key]
 items.append(dict(number=num,id=f'hfi_eat_{num:03}',page=page,categoryId=category,name=name,nameAr=ar or name,options=options,image=image,reviewRequired=reason,description='',descriptionAr=''))
assert sorted(i['number'] for i in items)==list(range(1,371)), 'Missing or duplicated printed menu number'
# Exact wording, no guessed size/protein labels or surcharges.
for item in items:
 n=item['number']
 if n<=4:
  item['description']='Mutton Tikka, Mutton Kebab, Lamb Chops, Arayes, Sheesh Tawook, Chicken Kebab, Chicken Wings'
  if n==4: item['description']='Mutton Tikka -1 Seek, Mutton Kebab-1 Seek, Lamb Chops-1 Pcs, Arayes-1 Pcs, Sheesh Tawook-1 Seek, Chicken Kebab-1 Seek, Chicken Wings'
  item['addons']=[dict(name='Hummus' if n==4 else 'Hummus & Mutabbal',nameAr='حمص' if n==4 else 'حمص ومتبل',priceFils={1:600,2:500,3:400,4:200}[n])]
 if n in [85,105,106]: item['preparations']=['Gravy','Dry']
 if n in range(268,272):
  item['description']={268:'STRAWBERRY, ORANGE, APPLE',269:'BEETROOT, LIME, APPLE',270:'STRAWBERRY, PINEAPPLE, MANGO, KIWI, APPLE',271:'CARROT, ORANGE, APPLE'}[n]+' — NO ICE, NO SUGAR'
  item['nameAr']=item['name'] # No Arabic dish name is printed for these four entries.
 if n in [114,115,370]:
  item['description']={114:'Traditional Indonesian stir fried rice in shrimp paste, served with sunny side up, satay and prawn crackers',115:'Thai flat noodle stir fry with a sweet-savoury sour sauce scattered with crushed peanuts',370:'Egg roast made with boiled eggs simmered in spicy onion tomato masala, curry leaves, ginger, garlic, aromatic spices'}[n]
 if item['page'] in [14,27,28,29,30]: item['packingNote']='Packing Charges of 0.50 Fils Applicable on Above Items'

for item in items:
 item['description']=json.loads((DEST/'descriptions.json').read_text()).get(str(item['number']),item['description'])

# Extract actual logo from the supplied back cover, preserving its lettering.
p=doc[31];im=Image.open(BytesIO(p.get_pixmap(dpi=300).tobytes('png'))).convert('RGB');f=im.height/1800
logo=im.crop(tuple(round(v*f) for v in (235,525,1025,1315)))
key=str(uuid.uuid5(uuid.NAMESPACE_URL,'eat-and-drink:logo:original-v2'))+'.webp';logo.save(DEST/'images'/key,'WEBP',quality=95)
b=(DEST/'images'/key).read_bytes();assets[key]=dict(id='hfa_eat_logo_v2',storageKey=key,sha256=hashlib.sha256(b).hexdigest(),bytes=len(b),width=logo.width,height=logo.height,page=32,kind='extracted-original')
manifest=dict(schemaVersion=1,venueId='hall_eat_and_drink',vendorId='hv_eat_and_drink',name='Eat & Drink — Al Reem Island',nameAr='كل واشرب — جزيرة الريم',address='Mangrove Place, opposite Sky Tower, Al Reem Island, Shams Abu Dhabi, Abu Dhabi, UAE',addressAr='مانغروف بليس، مقابل برج سكاي، جزيرة الريم، شمس أبوظبي، أبوظبي، الإمارات',website='https://eatanddrink.ae/',mapUrl='https://maps.app.goo.gl/g8fp3RVEz5HiQpv37?g_st=iw',phoneNumbers=['+97126669446','+97126669466','+971500000000'],contactSource='https://eatanddrink.ae/pdf/34.pdf',sourcePdf=str(PDF.relative_to(ROOT)),sourceSha256=hashlib.sha256(PDF.read_bytes()).hexdigest(),tableCount=12,currency='AED',logo=key,categories=categories,items=items,assets=list(assets.values()),notes=['All prices are VAT inclusive (printed on page 31).','The PDF photographs are illustrative; actual presentation may vary (printed on page 31).','Blackouts, glare, cropped text and ASP prices remain explicit review entries.','Unlabelled slash-separated prices retain numbered options; no serving sizes are invented.','Packing note is transcribed verbatim; no ambiguous surcharge is automatically applied.','Public phone/address source is the official branch PDF; its older prices are not imported.','Opening hours, tax registration number, allergens, merchant credentials and real staff contacts were not supplied.'])
(DEST/'catalog.json').write_text(json.dumps(manifest,ensure_ascii=False,indent=2)+'\n')
# Build original photo sheets as single restoration assets, with indexed cell manifests.
sheetdir=DEST/'restoration';sheetdir.mkdir(exist_ok=True)
foodassets=[a for a in assets.values() if not a['id'].startswith('hfa_eat_logo')]
sheets=[]
for start in range(0,len(foodassets),12):
 subset=foodassets[start:start+12];canvas=Image.new('RGB',(3072,2304),'white');cells=[]
 for j,a in enumerate(subset):
  tile=Image.open(DEST/'images'/a['storageKey']);tile.thumbnail((728,728))
  x=(j%4)*768+(768-tile.width)//2;y=(j//4)*768+(768-tile.height)//2
  canvas.paste(tile,(x,y));cells.append(dict(storageKey=a['storageKey'],column=j%4,row=j//4))
 name=f'sheet-{start//12+1:02}.png';canvas.save(sheetdir/name)
 sheets.append(dict(file=name,columns=4,rows=3,cells=cells))
(sheetdir/'sheets.json').write_text(json.dumps(sheets,indent=2)+'\n')
print(json.dumps(dict(items=len(items),priced=sum(not i['reviewRequired'] for i in items),review=sum(bool(i['reviewRequired']) for i in items),photos=len(foodassets),sheets=len(sheets)),indent=2))
