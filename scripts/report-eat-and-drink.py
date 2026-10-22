"""Export a source audit and side-by-side menu photo review, without secrets."""
from pathlib import Path
import csv, html, json

root = Path(__file__).resolve().parents[1]
dest = root/'data/eat-and-drink'
catalog = json.loads((dest/'catalog.json').read_text())
rows = []
cards = []
for item in catalog['items']:
    prices = '; '.join(f"{o['name']}: {'AED '+format(o['priceFils']/100, '.2f') if o['priceFils'] is not None else o['printedPrice']}" for o in item['options'])
    reason = '; '.join(item['reviewRequired'])
    rows.append([item['number'], item['page'], item['name'], item['nameAr'], prices, reason])
    e = html.escape
    original = item.get('originalImage', item['image'])
    pictures = (f'<figure><img loading="lazy" src="images/{original}" alt="Original PDF crop"><figcaption>Original PDF crop</figcaption></figure>'
                f'<figure><img loading="lazy" src="images/{item["image"]}" alt="Restored illustration"><figcaption>Restored illustration</figcaption></figure>') if original else '<p>No photograph printed for this entry.</p>'
    cards.append(f'<article data-review="{bool(reason)}"><h2>{item["number"]}. {e(item["name"])}</h2><p lang="ar" dir="rtl">{e(item["nameAr"])}</p><p>PDF page {item["page"]} · {e(prices)}</p>{"<p class=review>"+e(reason)+"</p>" if reason else ""}<div class="photos">{pictures}</div><p>{e(item["description"])}</p></article>')
for filename, data in [('menu-audit.csv', rows), ('needs-review.csv', [r for r in rows if r[-1]])]:
    with (dest/filename).open('w', newline='', encoding='utf-8-sig') as f:
        writer = csv.writer(f)
        writer.writerow(['Printed number', 'PDF page', 'Name', 'Arabic name', 'Printed choices and prices', 'Review reason'])
        writer.writerows(data)
(dest/'review.html').write_text('''<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Eat &amp; Drink menu review</title><style>body{font:16px system-ui;max-width:1100px;margin:2rem auto;padding:1rem;background:#faf7f2;color:#33251c}header{position:sticky;top:0;background:#faf7f2;padding:1rem;border-bottom:1px solid #ddd}input{padding:.7rem;width:90%;font:inherit}main{display:grid;grid-template-columns:repeat(auto-fit,minmax(320px,1fr));gap:1rem}article{background:white;border:1px solid #ddd;padding:1rem}article[hidden]{display:none}.photos{display:flex;gap:1rem}.photos figure{margin:0;width:50%}img{width:100%;aspect-ratio:1;object-fit:contain}figcaption{font-size:12px}.review{color:#963719}h2{font-size:18px}</style><header><h1>Eat &amp; Drink · source review</h1><p>370 numbered entries. Missing prices remain unknown. Restored illustrations can differ in fine details; compare against the original PDF crops.</p><input aria-label="Search menu review" placeholder="Search number or dish"><label><input id="pending" type="checkbox" style="width:auto"> Only entries needing name/price review</label></header><main>'''+''.join(cards)+'''</main><script>const search=document.querySelector('input');const pending=document.querySelector('#pending');function filter(){for(const article of document.querySelectorAll('article'))article.hidden=!article.textContent.toLowerCase().includes(search.value.toLowerCase())||(pending.checked&&article.dataset.review!=='True')}search.addEventListener('input',filter);pending.addEventListener('change',filter)</script></html>''')
print('Exported menu-audit.csv, needs-review.csv and review.html.')
