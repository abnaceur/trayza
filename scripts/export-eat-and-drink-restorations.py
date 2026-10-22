"""Slice reviewed image_gen atlas outputs; preserve original PDF crops and provenance.
No generative editing is performed here. Run after generation.json is complete.
"""
from pathlib import Path
import hashlib, json, shutil, uuid
from PIL import Image

root = Path(__file__).resolve().parents[1]
dest = root / 'data/eat-and-drink'
catalog = json.loads((dest/'catalog.json').read_text())
sheets = json.loads((dest/'restoration/sheets.json').read_text())
generation = json.loads((dest/'restoration/generation.json').read_text())
assert len(generation['outputs']) == len(sheets) == 26
generated_dir = dest/'restoration/generated'
generated_dir.mkdir(exist_ok=True)
originals = {a['storageKey']: a for a in catalog['assets'] if a['kind'] == 'extracted-original'}
assets = list(originals.values())
replacements = {}
for output in generation['outputs']:
    n = output['sheet']
    path = generated_dir/f'sheet-{n:02}.png'
    source = Path(output['path'])
    if source.exists() and source.resolve() != path.resolve():
        shutil.copyfile(source, path)
    assert path.exists(), f'Missing generated sheet {n}'
    # Relative workspace path makes the provenance portable.
    output['path'] = str(path.relative_to(root))
    output['sha256'] = hashlib.sha256(path.read_bytes()).hexdigest()
    im = Image.open(path).convert('RGB')
    output['width'], output['height'] = im.size
    sheet = sheets[n-1]
    for cell in sheet['cells']:
        original = originals[cell['storageKey']]
        col, row = cell['column'], cell['row']
        box = (round(col*im.width/4), round(row*im.height/3), round((col+1)*im.width/4), round((row+1)*im.height/3))
        tile = im.crop(box)
        key = str(uuid.uuid5(uuid.NAMESPACE_URL, f"eat-and-drink:restored:{original['storageKey']}:{output['sha256']}"))+'.webp'
        tile.save(dest/'images'/key, 'WEBP', quality=95)
        raw = (dest/'images'/key).read_bytes()
        asset = dict(id=original['id'].replace('hfa_eat_', 'hfa_eat_restored_'), storageKey=key,
                     sha256=hashlib.sha256(raw).hexdigest(), bytes=len(raw), width=tile.width, height=tile.height,
                     page=original['page'], kind='ai-restored-illustration', originalStorageKey=original['storageKey'],
                     sheet=n, column=col, row=row)
        assets.append(asset)
        replacements[original['storageKey']] = key
corrections_path = dest/'restoration/corrections.json'
if corrections_path.exists():
    corrections = json.loads(corrections_path.read_text())
    for correction in corrections:
        item = next(i for i in catalog['items'] if i['number'] == correction['number'])
        original_key = item.get('originalImage', item['image'])
        original = originals[original_key]
        path = generated_dir/f"item-{item['number']}-v2.png"
        source = Path(correction['path'])
        if source.exists() and source.resolve() != path.resolve(): shutil.copyfile(source, path)
        im = Image.open(path).convert('RGB')
        correction['path'] = str(path.relative_to(root))
        correction['sha256'] = hashlib.sha256(path.read_bytes()).hexdigest()
        key = str(uuid.uuid5(uuid.NAMESPACE_URL, f"eat-and-drink:restored:{original_key}:{correction['sha256']}"))+'.webp'
        im.save(dest/'images'/key, 'WEBP', quality=95)
        raw = (dest/'images'/key).read_bytes()
        assets.append(dict(id=original['id'].replace('hfa_eat_', 'hfa_eat_restored_')+'_v2', storageKey=key,
            sha256=hashlib.sha256(raw).hexdigest(), bytes=len(raw), width=im.width, height=im.height,
            page=original['page'], kind='ai-restored-illustration', originalStorageKey=original_key))
        item['previousImage'] = replacements[original_key]
        replacements[original_key] = key
    corrections_path.write_text(json.dumps(corrections, ensure_ascii=False, indent=2)+'\n')
for item in catalog['items']:
    original = item.get('originalImage', item['image'])
    if original:
        item['originalImage'] = original
        item['image'] = replacements[original]
catalog['assets'] = assets
catalog['imageRestoration'] = dict(mode=generation['mode'], manifest='restoration/generation.json',
    count=len(replacements), note='AI-restored illustrations based on the PDF. Fine details may differ. Original crops and original PDF are retained.')
(dest/'catalog.json').write_text(json.dumps(catalog, ensure_ascii=False, indent=2)+'\n')
(dest/'restoration/generation.json').write_text(json.dumps(generation, ensure_ascii=False, indent=2)+'\n')
print(f'Exported {len(replacements)} restored illustrations; retained {len(originals)} original assets.')
