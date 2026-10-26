"""Draft palettes derived from restaurant logos/site styles; never invent logo permission."""
import json,re,subprocess,hashlib,io,colorsys
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
from PIL import Image
rs=json.load(open('data/prospects-100/research.json'));ds=json.load(open('data/prospects-100/delivery-menus.json'));root=Path('apps/backend/packages/api/private/hall-assets');out=[]
def rgb(c):
 m=re.fullmatch(r'rgba?\((\d+), (\d+), (\d+)(?:, ([\d.]+))?\)',c or '')
 return tuple(map(int,m.groups()[:3])) if m and (m[4] is None or float(m[4])>.5) else None
def hexa(c):return '#'+''.join(f'{v:02x}' for v in c)
def contrast(c):
 linear=[v/255/12.92 if v/255<=.04045 else ((v/255+.055)/1.055)**2.4 for v in c];return 1.05/(.2126*linear[0]+.7152*linear[1]+.0722*linear[2]+.05)
def work(r):
 d=next((d for d in ds if d['name']==r['name'] and d.get('branch',{}).get('logo')),None);base=root/'prospects/research'/r['id'];result={'id':r['id'],'name':r['name'],'status':'brand-evidence-pending'};colors=[]
 capture=base/'menu-review/result.json';text=base/'menu-review/source.txt';c=json.loads(capture.read_text()) if capture.exists() else {};valid=c.get('passed') and text.exists() and len(text.read_text())>500 and not any(s in text.read_text().lower() for s in ['critical error on this website','verify you are human','access denied'])
 if d and r['name'] not in ['Al Farah','Najd Palace']:
  url=d['branch']['logo'];path=base/'brand-reference.png'
  try:
   data=subprocess.run(['curl','--fail','--silent','--location','--max-time','15','--url',url],capture_output=True,timeout=20,check=True).stdout
   im=Image.open(io.BytesIO(data)).convert('RGBA');bg=Image.new('RGBA',im.size,'white');bg.alpha_composite(im);im=bg.convert('RGB');im.save(path);small=im.resize((120,120)).quantize(colors=12).convert('RGB');colors=[color for count,color in sorted(small.getcolors(20000),reverse=True) if max(color)-min(color)>25 and sum(color)<680];result.update(sourceUrl=url,sourceAsset=str(path.relative_to(root)),sourceKind='restaurant-logo-palette',sha256=hashlib.sha256(data).hexdigest())
  except Exception as e:result['error']=str(e)[:100]
 if valid:
  styles=c.get('dom',{}).get('style',[]);siteColors=[rgb(s.get(k)) for s in styles for k in ['color','background']];siteColors=[x for x in siteColors if x and max(x)-min(x)>20 and sum(x)<680]
  if not colors:colors=siteColors
  if not result.get('sourceUrl'):result.update(sourceUrl=c['url'],sourceAsset=str((base/'menu-review/source.png').relative_to(root)),sourceKind='official-website-styles')
  result['sourceFont']=next((s['font'] for s in styles if s.get('font')),None)
 if result.get('sourceUrl'):
  primary=colors[0] if colors else (35,35,35);secondary=colors[1] if len(colors)>1 else primary
  adjusted=primary
  while contrast(adjusted)<4.5:adjusted=tuple(int(v*.9) for v in adjusted)
  result.update(status='source-derived-draft',primary=hexa(adjusted),secondary=hexa(secondary),background='#f6f4ef',font='serif' if result.get('sourceFont') and 'serif' in result['sourceFont'] and 'sans-serif' not in result['sourceFont'] else 'sans-serif',palette=[hexa(x) for x in colors[:6]],contrastAdjusted=primary!=adjusted)
 return result
with ThreadPoolExecutor(max_workers=6) as pool:out=list(pool.map(work,rs))
Path('data/prospects-100/brand-evidence.json').write_text(json.dumps(out,ensure_ascii=False,indent=2));print('Palettes',sum(r['status']=='source-derived-draft' for r in out),'/',len(out))
