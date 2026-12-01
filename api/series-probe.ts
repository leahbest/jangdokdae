// 임시: 선물 장독 목록 만들기 확인용 (확인 끝나면 지워요)
// GET /api/series-probe?q=민음사 세계문학전집&pages=3
import { HttpError, fetchWithTimeout, one, type Req, type Res } from './_lib.js';

type Item = { itemId: number; title?: string; subTitle?: string; author?: string; publisher?: string; publishDate?: string;
  goodsSortNm?: string; goodsType?: string; isbn13?: string; cover?: string; series?: { seriesId: number; seriesName: string }[] };

export default async function handler(req: Req, res: Res) {
  try {
    const key = process.env.YES24_KEY?.trim();
    if (!key) throw new HttpError(503, 'no key');
    const q = one(req.query.q);
    if (!q || q.length > 60) throw new HttpError(400, 'q');
    const pages = Math.min(Math.max(Number(one(req.query.pages)) || 1, 1), 8);
    const category = one(req.query.category) || 'BOOK';
    const sort = one(req.query.sort) || 'RELATION';
    const out: Item[] = [];
    let total = 0;
    for (let page = 1; page <= pages; page++) {
      const u = new URL('https://apis.yes24.com/v1/goods/itemList');
      u.searchParams.set('query', q);
      u.searchParams.set('category', category);
      u.searchParams.set('sort', sort);
      u.searchParams.set('page', String(page));
      u.searchParams.set('pageSize', '100');
      u.searchParams.set('detail', 'Y');
      const r = await fetchWithTimeout(u.toString(), { headers: { 'X-Api-Key': key, accept: 'application/json' } }, 9000);
      if (r.status === 404) break;
      if (!r.ok) throw new HttpError(502, `yes24 ${r.status} ${(await r.text()).slice(0, 200)}`);
      const body = (await r.json()) as { data?: { items?: Item[]; totalCount?: number } };
      total = body.data?.totalCount ?? total;
      const items = body.data?.items || [];
      out.push(...items);
      if (items.length < 100) break;
      await new Promise((ok) => setTimeout(ok, 250));
    }
    res.setHeader('Cache-Control', 'no-store');
    res.status(200).json({
      total,
      count: out.length,
      items: out.map((b) => ({ id: b.itemId, t: b.title, st: b.subTitle, a: b.author, p: b.publisher, d: b.publishDate, k: b.goodsSortNm, gt: b.goodsType,
        isbn: b.isbn13, s: (b.series || []).map((x) => `${x.seriesId}:${x.seriesName}`).join('|'), c: b.cover })),
    });
  } catch (e) {
    const err = e instanceof HttpError ? e : new HttpError(500, String(e));
    res.status(err.status).json({ error: err.message });
  }
}
