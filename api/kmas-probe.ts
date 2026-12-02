// 임시: 만화규장각 Open API 확인용 (확인 끝나면 지워요)
// GET /api/kmas-probe?mode=list|title&q=...
import { HttpError, fetchWithTimeout, one, type Req, type Res } from './_lib.js';

export default async function handler(req: Req, res: Res) {
  try {
    const key = process.env.KMAS_KEY?.trim();
    if (!key) throw new HttpError(503, 'no KMAS_KEY');
    const mode = one(req.query.mode) || 'list';
    const q = one(req.query.q).slice(0, 40);
    const host = one(req.query.host) === 'bare' ? 'https://kmas.or.kr' : 'https://www.kmas.or.kr';
    const ep = one(req.query.ep) === 'dcmt' ? 'dcmtDtaList' : 'bookAndWebtoonList';
    const u = new URL(`${host}/openapi/search/${ep}`);
    u.searchParams.set('prvKey', one(req.query.badkey) ? 'WRONGKEY123' : key);
    if (one(req.query.isbn)) u.searchParams.set('isbn', one(req.query.isbn));
    u.searchParams.set('viewItemCnt', one(req.query.n) || '5');
    u.searchParams.set('pageNo', one(req.query.page) || '1');
    if (one(req.query.se)) u.searchParams.set('listSeCd', one(req.query.se));
    if (mode === 'title' && q) u.searchParams.set('title', q);
    if (mode === 'prdct' && q) u.searchParams.set('prdctNm', q);
    if (one(req.query.from)) u.searchParams.set('startDate', one(req.query.from));
    if (one(req.query.to)) u.searchParams.set('endDate', one(req.query.to));
    const t = Date.now();
    const r = await fetchWithTimeout(u.toString(), { headers: { accept: 'application/json' } }, 15000);
    const text = await r.text();
    let body: unknown = null;
    try { body = JSON.parse(text); } catch { body = text.slice(0, 500); }
    res.setHeader('Cache-Control', 'no-store');
    res.status(200).json({ status: r.status, ms: Date.now() - t, keyLen: key.length, url: u.toString().replace(key, '***'), body });
  } catch (e) {
    const err = e instanceof HttpError ? e : new HttpError(500, String(e));
    res.status(err.status).json({ error: err.message });
  }
}
