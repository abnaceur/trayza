"""Read public sources into a reproducible research snapshot; never send outreach."""
import csv, hashlib, json, re, sys, time, subprocess
from pathlib import Path
from urllib.parse import urljoin, urlparse
from concurrent.futures import ThreadPoolExecutor, as_completed
sys.path.insert(0, str(Path('.hall-tools/prospect-python').resolve()))
import requests
from bs4 import BeautifulSoup

ROOT=Path('apps/backend/packages/api/private/hall-assets/prospects/research')
OUT=Path('data/prospects-100/research.json')
NOW=time.strftime('%Y-%m-%dT%H:%M:%SZ',time.gmtime())
def slug(s): return re.sub(r'[^a-z0-9]+','-',s.lower()).strip('-')
def fetch(url, directory):
    response=subprocess.run(['curl','--fail','--silent','--show-error','--location','--max-redirs','4','--max-time','20','--max-filesize','25000000','--url',url],capture_output=True,check=True,timeout=25)
    data=response.stdout
    key=hashlib.sha256(data).hexdigest()
    pdf=data.startswith(b'%PDF')
    filename=key+('.pdf' if pdf else '.html')
    (directory/filename).write_bytes(data)
    return {'url':url,'requestedUrl':url,'sha256':key,'asset':str(directory/filename),'fetchedAt':NOW,'format':'pdf' if pdf else 'html'}, data

def parse(data,url):
    soup=BeautifulSoup(data,'html.parser')
    links=[]
    for a in soup.select('a[href]'):
        href=urljoin(url,a['href']);label=a.get_text(' ',strip=True)
        if href.startswith(('https://','http://')):links.append({'url':href,'label':label[:180]})
    phones=list(dict.fromkeys(a['href'].split(':',1)[1].split('?')[0] for a in soup.select('a[href^="tel:"]')))
    emails=list(dict.fromkeys(a['href'].split(':',1)[1].split('?')[0] for a in soup.select('a[href^="mailto:"]')))
    images=[{'url':urljoin(url,i.get('src') or i.get('data-src','')), 'alt':i.get('alt','')} for i in soup.find_all('img') if i.get('src') or i.get('data-src')]
    items=[]
    # Talabat's public page snapshot: factual product fields only, choices need review.
    state=soup.find('script',id='__NEXT_DATA__')
    if state:
        try:
            page=json.loads(state.string)['props']['pageProps'];menu=page.get('initialMenuState',{}).get('menuData',{})
            for i in menu.get('items',[]):
                if i.get('name') and i.get('sectionId',0)>=0:
                    p=i.get('price');items.append({'name':i['name'],'category':i.get('originalSection') or i.get('sectionName') or 'Menu','priceFils':round(p*100) if isinstance(p,(int,float)) and p>0 else None,'sourceItemId':str(i['id']),'sourceUrl':url,'imageUrl':i.get('originalImage') or i.get('image'),'optionsRequireReview':bool(i.get('hasChoices')),'extraction':'public-menu-json'})
        except (KeyError,TypeError,ValueError):pass
    # Schema.org MenuItem/Product offers retain exact price, no estimates.
    def walk(obj,category='Menu'):
        if isinstance(obj,list):
            for o in obj:walk(o,category)
        elif isinstance(obj,dict):
            typ=obj.get('@type');category=obj.get('name',category) if typ=='MenuSection' else category
            if typ in ['MenuItem','Product'] and isinstance(obj.get('name'),str):
                offers=obj.get('offers',{});offers=offers[0] if isinstance(offers,list) and offers else offers
                if isinstance(offers,dict) and offers.get('priceCurrency')=='AED' and re.fullmatch(r'\d+(\.\d{1,2})?',str(offers.get('price',''))):
                    image=obj.get('image');image=image[0] if isinstance(image,list) and image else image
                    items.append({'name':obj['name'],'category':category,'priceFils':round(float(offers['price'])*100),'sourceUrl':url,'imageUrl':image if isinstance(image,str) else None,'extraction':'schema-org'})
            for v in obj.values():
                if isinstance(v,(dict,list)):walk(v,category)
    for script in soup.select('script[type="application/ld+json"]'):
        try:walk(json.loads(script.string or ''))
        except (ValueError,TypeError):pass
    # Explicit single product heading and a currency-qualified price within the smallest card.
    if not items:
        for h in soup.select('h3,h4,h5,h6'):
            name=h.get_text(' ',strip=True)
            if not name or len(name)>120 or re.match(r'^(AED|Quick facts|Individual|Business Lunch|Sunday Brunch|Sunday Lunch)',name,re.I):continue
            parent=h.parent
            for _ in range(3):
                if parent is None:break
                if len(parent.select('h3,h4,h5,h6'))>1:break
                txt=parent.get_text(' ',strip=True)
                prices=re.findall(r'(?:AED\s*(\d+(?:\.\d{1,2})?)|(\d+(?:\.\d{1,2})?)\s*AED)',txt,re.I)
                if len(prices)==1:
                    price=next(x for x in prices[0] if x);img=parent.find('img');src=img.get('src') if img else None
                    items.append({'name':name,'category':'Published menu','priceFils':round(float(price)*100),'sourceUrl':url,'imageUrl':urljoin(url,src) if src else None,'extraction':'explicit-aed-card','requiresReview':True});break
                parent=parent.parent
    text=soup.get_text(' ',strip=True)
    colors=re.findall(r'#[0-9a-fA-F]{6}\b',str(soup))
    unique={}
    for i in items:unique.setdefault((i['name'],i['category'],i['priceFils']),i)
    return {'links':links,'phones':phones,'emails':emails,'images':images,'items':list(unique.values()),'colors':list(dict.fromkeys(colors))[:30],'title':soup.title.get_text(' ',strip=True) if soup.title else '', 'textPreview':text[:800]}

def research(row):
    ident=slug(row['name']);directory=ROOT/ident;directory.mkdir(parents=True,exist_ok=True)
    result={**row,'id':ident,'researchedAt':NOW,'locationEvidence':{'url':row['sourceUrl'],'address':row['location'],'type':'published-location','mall':False},'sources':[],'menuSources':[],'items':[],'contacts':[],'imageReferences':[],'errors':[],'brandColors':[]}
    urls=[row['sourceUrl']]
    origin=urlparse(row['sourceUrl']);home=f'{origin.scheme}://{origin.netloc}/'
    thirdparty=any(d in origin.netloc for d in ['michelin','tripadvisor','zomato','waze','yandex','yango','visitabudhabi','squaremeal','localemirates','locallya','yallaabudhabi','heyzine','qwiqtap','linktr.ee'])
    if not thirdparty and home!=urls[0] and not row['sourceUrl'].endswith('.pdf'):urls.append(home)
    done=set()
    for url in urls:
        if url in done or len(done)>=6:continue
        done.add(url)
        try:
            meta,data=fetch(url,directory);result['sources'].append(meta)
            if meta['format']=='pdf':
                result['menuSources'].append({'url':url,'asset':meta['asset'],'status':'pdf-extraction-pending'});continue
            p=parse(data,meta['url'])
            result['contacts'].extend({'kind':kind,'value':value,'sourceUrl':url} for kind,values in [('phone',p['phones']),('email',p['emails'])] for value in values)
            result['items'].extend(p['items']);result['imageReferences'].extend({**i,'sourcePage':url,'rightsStatus':'pending'} for i in p['images'])
            if not thirdparty: result['brandColors'].extend(p['colors'])
            menu=[a for a in p['links'] if re.search(r'menu|\.pdf(?:$|\?)|talabat.com/.*/restaurant/',a['url']+' '+a['label'],re.I) and not re.search(r'privacy|terms|careers|#',a['url'],re.I)]
            result['menuSources'].extend(menu)
            if len(urls)<6:
                # Follow explicit restaurant menu links, never unrelated directory recommendations.
                if not thirdparty:
                    for a in menu:
                        if len(urls)>=6:break
                        if a['url'] not in urls:urls.append(a['url'])
        except Exception as e:result['errors'].append({'url':url,'error':str(e)[:200]})
    unique={}
    for i in result['items']:unique.setdefault((i['name'],i['category'],i['priceFils']),i)
    result['items']=list(unique.values())
    result['menuSources']=list({i['url']:i for i in result['menuSources']}.values())
    result['brandColors']=list(dict.fromkeys(result['brandColors']))[:30]
    (directory/'research.json').write_text(json.dumps(result,ensure_ascii=False,indent=2))
    return result

if __name__ == '__main__':
    rows=list(csv.DictReader(open('data/prospects-100/candidates.tsv'),delimiter='\t'))
    if len(rows)!=100 or len({slug(r['name']) for r in rows})!=100:raise ValueError('Exactly 100 distinct restaurants required')
    existing=[]
    for name in ['reem-mall','al-wahda-mall']:
        existing.extend(slug(r['name']) for r in json.loads(Path(f'data/{name}.json').read_text())['restaurants'])
    existing.append('eat-drink')
    if set(existing)&{slug(r['name']) for r in rows}:raise ValueError('Existing restaurant reused')
    results=[]
    with ThreadPoolExecutor(max_workers=5) as pool:
        futures={pool.submit(research,row):row for row in rows}
        for future in as_completed(futures):
            row=futures[future]
            try:r=future.result();results.append(r);print(f"{len(results)}/100 {r['name']}: {len(r['items'])} products, {len(r['menuSources'])} menu links",flush=True)
            except Exception as e: print('FAILED',row['name'],str(e),flush=True)
            OUT.write_text(json.dumps(sorted(results,key=lambda r:r['id']),ensure_ascii=False,indent=2))
