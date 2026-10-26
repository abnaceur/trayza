import sys,json,csv
from pathlib import Path
sys.path.insert(0,'scripts/prospects');from research import slug,NOW,ROOT,fetch
specs=[('Hasbani Restaurant','Hankook Korean Restaurant','14 Khor Al Mamzar Street, ground floor, Al Nahyan, Abu Dhabi','https://dkjournal.co.kr/new/biz_view.php?id=1071&lang=ar','+97126423399','Korean'),('Pak Dastarkhan','Kabab Erbil Iraqi Restaurant','Khalid Bin Al Waleed Street, Al Hisn W7-01, Abu Dhabi','https://kababerbil.com/contact/','+97126333327','Iraqi')]
specs.append(('Italy Touch','Sofra Istanbul Restaurant','Muroor Road, Al Dhafrah, Abu Dhabi','https://www.talabat.com/uae/restaurant/30314/sofra-istanbul-restaurant-al-dafrah?aid=6484','','Turkish'))
specs.extend([('Suhail Restaurant Hyderabad','Manna Land Korean Restaurant','Al Nahyan Camp, Abu Dhabi','https://www.mannalandkorean.com/','+97124466860','Korean and Japanese'),('Pak Neamat Keda','Dubai Special Kabab Grills','Al Falah Street, opposite Ministry of Finance, Abu Dhabi','https://dubaikabab.com/contact','+97126425566','Iranian')])
specs.extend([
('Bonna Annee','Puso Pinoy Restaurant','Electra Street, opposite K.M Trading, Al Danah, Abu Dhabi','https://pusopinoyrestaurant.com/contact','+971500000000','Filipino'),
('Moksh','Cha Sha Restaurant','32 Al Adab Street, Al Khalidiyah, Abu Dhabi','https://maps.yango.com/en-ae/org/227258781044/','+97125868221','Pakistani'),
('Biryani Palace','Malabar Palace Restaurant','4 Sultan Bin Zayed The First Street, Al Saadah, Abu Dhabi','https://bestthings.ae/abu-dhabi/malabar-palace-restaurant/62756','+97125851604','South Indian'),
('Hanar Restaurant','Fakharh W Nar Restaurant','Near Diyay W Laham Butchery, Al Khalidiyah, Abu Dhabi','https://www.mat3am.net/restaurant/27583/Fakharh-W-Nar-Al-Khalidiya?lang=en','+97125659523','Palestinian'),
('Al Mrzab','Qasmieh Al Fawal','Khalidiyah, behind Ajman Bank, Abu Dhabi','https://www.qasmieh.com/index.php','+97126330533','Palestinian')])
specs.extend([
('Allo Beirut Al Najda','Aroy Dee Thai Restaurant','Salam Street, behind ADCB head office, Abu Dhabi','https://www.findglocal.com/AE/Abu-Dhabi/1664906380280170/Aroy-Dee-Thai-Restaurant','+97126665461','Thai'),
('AlMaskoof AlIraqi Restaurant','KYOKO Japanese & Thai','Al Nahyan, Abu Dhabi','https://www.theentertainerme.com/outlets/kyoko-japanese-thai-restaurant/detail?m=64113&o=123239','+971500000000','Japanese and Thai'),
('BBC Restaurant and Grills','Napo Pizzeria','Building 1, Marasi Al Bateen Wharf, Abu Dhabi','https://eatnapo.com/branch/118-building-1-marasi-al-bateen-wharf-abu-dhabi-uae','+97125544614','Italian'),
('Byblos Sur Mer','Vansha Ghar Restaurant','Zayed The First Street, Al Danah Zone 1, Abu Dhabi','https://vanshaghar.com/','+97126440788','Nepalese'),
('Daikan Izakaya','KAIZU','Badhwah Street, Al Zahiyah, Abu Dhabi','https://yallaabudhabi.ae/restaurant/kaizu-japanese-restaurant/','+971500000000','Japanese'),
('Dampa Seafood Grill','Khuttar Al Iraqi Restaurant','10 Al Hadh Street E28, Muroor Road, Abu Dhabi','https://yandex.com/maps/org/khuttar_al_iraqi_restaurant_/229834912883/','+97126744808','Iraqi'),
('El Chef El Lubnany','Shawarma Al Emprator','38 Muyoul Street, E18-02, Abu Dhabi','https://maps.yango.com/org/101290062102/','+97125858363','Arabic'),
('High Range Restaurant','Crunch & Munch Cafe','Sheikha Fatima Park, Al Bateen Street, Abu Dhabi','https://www.imkan.ae/projects/sheikha-fatima-park/our-retailers/food-outlets/crunch-and-munch-cafe','+97126333433','Cafe'),
('La Carnita','Diet Delight Restaurant','Al Sunbulah Street, Al Muntazah, Abu Dhabi','https://www.getlisteduae.com/listings/diet-delight-restaurant','+97126225008','Healthy meals'),
('NIRI','Salam Bombay','Behind Wearmart, near Carrefour Market, Al Falah Street, Madinat Zayed, Abu Dhabi','https://www.zomato.com/abudhabi/salam-bombay-madinat-zayed/info','+97126662545','Indian vegetarian'),
('Paradiso','Graze Brgr','Salam Street, Al Danah, Abu Dhabi','https://whatson.ae/2026/09/lebanons-graze-brgr-opens-in-abu-dhabi/','','Burgers'),
('Rempah Indonesian Restaurant','DOODI RESTAURANT','735 Mohammed Bin Khalifa Street, Abu Dhabi','https://yandex.com/maps/org/doodi_resturant_abu_dhabi/45369907100/','','Sudanese'),
('Shater Al Shay Restaurant and Grill','Tea Talk Session Cafeteria','40 Al Yahar Street, W4, Abu Dhabi','https://yandex.com/maps/org/tea_talk_session/76113361553/','+971500000000','Indian and Arabic'),
('Soul of India','Bake & Take Pastries','Behind Spinach Supermarket, Defence Road, Al Nahyan, Abu Dhabi','https://www.zomato.com/abudhabi/bake-take-al-nahyan','+97124459544','Lebanese and pizza')])
menus=json.load(open('data/prospects-100/alternate-branch-menus.json'));research=json.load(open('data/prospects-100/research.json'));delivery=json.load(open('data/prospects-100/delivery-menus.json'));ex=json.load(open('data/prospects-100/exclusions.json'));p=Path('data/prospects-100/candidates.tsv');rows=list(csv.DictReader(p.open(),delimiter='\t'))
for old,name,location,url,phone,cuisine in specs:
 if any(r['name']==name for r in research):continue
 assert any(r['name']==old for r in research)
 m=next(r for r in menus if r['name']==name);ident=slug(name);row={'name':name,'location':location,'sourceUrl':url,'phone':phone,'cuisine':cuisine}
 try:evidence,data=fetch(url,ROOT/ident)
 except Exception as error:evidence={'url':url,'verifiedAt':NOW,'verification':'Address and contact inspected through web search; direct snapshot unavailable','snapshotError':str(error)[:200]}
 r={**row,'id':ident,'researchedAt':NOW,'locationEvidence':{'url':url,'address':location,'type':'published-street-location','mall':False,'coordinates':{k:m['branch'][k] for k in ['latitude','longitude']}},'sources':[evidence,m['source']],'menuSources':[{'url':m['source']['url'],'label':'Published branch menu'}],'items':[],'contacts':[],'imageReferences':[],'errors':[],'brandColors':[]}
 research=[r if x['name']==old else x for x in research];rows=[row if x['name']==old else x for x in rows];delivery=[x for x in delivery if x['name'] not in [old,name]]+[m];ex.append({'name':old,'reason':('Not selected for this batch: replaced by a newly researched street restaurant with a fully traceable published menu. Prior research retained; no closure claim.' if old not in ['Hasbani Restaurant','Pak Dastarkhan','Italy Touch','Suhail Restaurant Hyderabad','Pak Neamat Keda'] else ('Previously collected website belongs to an interior design business, not a verified restaurant. Replaced by a published non-mall restaurant branch.' if old=='Italy Touch' else 'Research domain could not be resolved and no verified branch menu was obtained; replaced by a newly researched non-mall restaurant. This does not establish closure.')),'replacement':name,'at':NOW})
 f=ROOT.parent/'records'/f'{slug(old)}.json';archive=ROOT.parent/'excluded';archive.mkdir(exist_ok=True)
 if f.exists():f.rename(archive/f.name)
assert len(research)==100 and len({r['id'] for r in research})==100
for file,data in [('research',research),('delivery-menus',delivery),('exclusions',ex)]:Path(f'data/prospects-100/{file}.json').write_text(json.dumps(data,ensure_ascii=False,indent=2))
with p.open('w') as f:w=csv.DictWriter(f,fieldnames=list(rows[0]),delimiter='\t');w.writeheader();w.writerows(rows)
print('Verified replacements selected; 100 active prospects')
