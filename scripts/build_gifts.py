"""할머니의 선물 목록 만들기: data/gifts-raw/*.json → public/gifts/*.json
실행: python3 scripts/build_gifts.py
"""
import json, re, pathlib

ROOT = pathlib.Path(__file__).resolve().parent.parent
RAW, OUT = ROOT / 'data/gifts-raw', ROOT / 'public/gifts'
OUT.mkdir(parents=True, exist_ok=True)

def https(u):
    return u.replace('http://', 'https://', 1) if u else None

def author(a):
    return re.sub(r'\s*(공)?저(?=\s*(/|,|$))', '', a or '').strip()

def yes24_series(file, series_id):
    items = [x for x in json.load(open(RAW / file))['items'] if series_id in x['s']]
    seen, out = set(), []
    for x in sorted(items, key=lambda x: (x['d'] or '', x['id'])):
        if x['t'] in seen:
            continue
        seen.add(x['t'])
        out.append({
            'title': x['t'], 'creator': author(x['a']),
            'sub': ' · '.join(filter(None, [x['p'], (x['d'] or '')[:4]])),
            'cover_url': https(x['c']), 'source_url': f"https://www.yes24.com/product/goods/{x['id']}",
        })
    return out

def minumsa():
    out = []
    for b in json.load(open(RAW / 'minumsa-official.json')):
        tr = f"{b['translator']} 옮김" if b.get('translator') else ''
        out.append({
            'title': b['title'], 'creator': b['author'],
            'sub': ' · '.join(filter(None, [f"세계문학전집 {b['n']:03d}", tr])),
            'cover_url': https(b.get('cover')), 'source_url': b.get('link') or b.get('url') or None,
        })
    return out

GIFTS = [
    {'id': 'hankyoreh-turn', 'name': '한겨레 턴 시리즈', 'jar_name': '한겨레 턴', 'type': 'book',
     'note': '요즘 청소년 소설 중에 제일 맛 좋은 것만 골라 담갔다. 한 권씩 꺼내 먹어 보거라.',
     'items': yes24_series('turn.json', '339244')},
    {'id': 'safehouse-short', 'name': '안전가옥 쇼-트', 'jar_name': '안전가옥 쇼-트', 'type': 'book',
     'note': '짧고 매콤한 장르소설들이다. 출출할 때 하나씩 집어 먹기 좋지.',
     'items': yes24_series('safehouse-short.json', '267370')},
    {'id': 'minumsa-world', 'name': '민음사 세계문학전집', 'jar_name': '민음사 세계문학전집', 'type': 'book',
     'note': '할미가 평생 묵힌 큰 장독이다. 1권부터 차근차근, 천천히 깨 보거라.',
     'items': minumsa()},
]

index = []
for g in GIFTS:
    (OUT / f"{g['id']}.json").write_text(json.dumps(g['items'], ensure_ascii=False, separators=(',', ':')))
    index.append({k: g[k] for k in ('id', 'name', 'jar_name', 'type', 'note')} | {
        'count': len(g['items']), 'preview': [i['cover_url'] for i in g['items'] if i['cover_url']][:3]})
    print(g['name'], len(g['items']))
(OUT / 'index.json').write_text(json.dumps(index, ensure_ascii=False, indent=1))
