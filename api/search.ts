// 표지 검색: GET /api/search?type=book&q=데미안
// 책·웹소설 → 예스24(없으면 카카오), 웹툰·만화 → 만화규장각 연재 웹툰 + 예스24 단행본, 나머지는 표지 넣기
// 키는 Vercel 환경 변수(YES24_KEY, KAKAO_REST_KEY, TMDB_TOKEN)에만 둬요.
import { HttpError, decode, fetchWithTimeout, https, one, type Hit, type Req, type Res } from './_lib.js';

function need(name: string, label: string) {
  const v = process.env[name];
  if (!v) throw new HttpError(503, `${label} 검색을 준비하고 있어요. 잠시만 ‘표지 넣기’ 탭으로 담아주세요.`);
  return v;
}

/* ── 카카오(다음) 책 검색 ── (알라딘 OpenAPI는 2026-10-30 종료) */
type KakaoBook = { title: string; authors: string[]; translators: string[]; publisher: string; datetime: string; thumbnail: string; url: string };

/** 카카오 썸네일(120x174)에서 원본 표지 주소를 꺼내요. */
function bigCover(thumb: string) {
  if (!thumb) return null;
  try {
    const f = new URL(thumb).searchParams.get('fname');
    if (f) return https(decodeURIComponent(f));
  } catch { /* 그대로 사용 */ }
  return https(thumb);
}

async function kakaoBooks(q: string): Promise<Hit[]> {
  const key = need('KAKAO_REST_KEY', '카카오');
  const u = new URL('https://dapi.kakao.com/v3/search/book');
  u.searchParams.set('query', q);
  u.searchParams.set('size', '30');
  const r = await fetchWithTimeout(u.toString(), { headers: { Authorization: `KakaoAK ${key}` } });
  if (r.status === 401) throw new HttpError(502, '카카오 키가 맞지 않아요.');
  if (!r.ok) throw new HttpError(502, `카카오 검색 오류 (${r.status})`);
  const data = (await r.json()) as { documents?: KakaoBook[] };
  return (data.documents || []).map((b) => ({
    title: decode(b.title),
    creator: (b.authors || []).join(', '),
    sub: [b.translators?.length ? `${b.translators.join(', ')} 옮김` : '', b.publisher, (b.datetime || '').slice(0, 4)].filter(Boolean).join(' · '),
    cover: bigCover(b.thumbnail),
    link: https(b.url),
  }));
}

/* ── 예스24 Open API ── (https://developers.yes24.com, 초당 5회·하루 5,000회) */
type Yes24Item = { itemId: number; title?: string; subTitle?: string; author?: string; publisher?: string;
  publishDate?: string; goodsSortNm?: string; cover?: string; link?: string; mobileLink?: string };

/** 예스24 검색. 결과가 없거나 오류면 null을 돌려줘서 카카오로 넘어가요. */
async function yes24Books(q: string): Promise<Hit[] | null> {
  const key = process.env.YES24_KEY?.trim();
  if (!key) return null;
  // 인기도순과 정확도순을 함께 받아 합쳐요. (인기도순만 쓰면 '파친코'처럼 원하는 책이 아예 빠지는 일이 있어요)
  const call = async (sort: 'DEFAULT' | 'RELATION'): Promise<Yes24Item[] | null> => {
    const u = new URL('https://apis.yes24.com/v1/goods/itemList');
    u.searchParams.set('query', q);
    u.searchParams.set('category', 'ALL');
    u.searchParams.set('sort', sort);
    u.searchParams.set('pageSize', '30');
    try {
      const r = await fetchWithTimeout(u.toString(), { headers: { 'X-Api-Key': key, accept: 'application/json' } }, 6000);
      if (r.status === 404) return [];
      if (!r.ok) { console.warn('yes24', sort, r.status, await r.text().catch(() => '')); return null; }
      const body = (await r.json().catch(() => null)) as { data?: { items?: Yes24Item[] } } | null;
      return body?.data?.items || [];
    } catch {
      return null;
    }
  };
  const [pop, rel] = await Promise.all([call('DEFAULT'), call('RELATION')]);
  if (!pop && !rel) return null;
  const seen = new Set<number>();
  const items = [...(pop || []), ...(rel || [])]
    .filter((b) => !/음반|DVD|블루레이|LP|굿즈|문구/i.test(b.goodsSortNm || ''))
    .filter((b) => (seen.has(b.itemId) ? false : (seen.add(b.itemId), true)));
  if (!items.length) return null;
  // 제목이 검색어와 맞는 책을 위로. 같은 점수끼리는 인기도순 → 정확도순 결과 순서 그대로.
  const norm = (x: string) => decode(x).replace(/[\s\p{P}]/gu, '').toLowerCase();
  const nq = norm(q);
  const score = (b: Yes24Item) => {
    const t = norm(b.title || '');
    if (t === nq) return 3;
    if (t.startsWith(nq)) return 2;
    return t.includes(nq) ? 1 : 0;
  };
  const ranked = items.map((b, i) => ({ b, i, s: score(b) })).sort((x, y) => y.s - x.s || x.i - y.i).map((x) => x.b).slice(0, 40);
  return ranked.map((b) => ({
    title: decode(b.title || ''),
    creator: decode(b.author || '').replace(/\s*저(?=\s*(\/|,|$))/g, '').trim(),
    sub: [b.goodsSortNm === 'eBook' || /전자책|eBook/i.test(b.goodsSortNm || '') ? 'eBook' : '', b.publisher, (b.publishDate || '').slice(0, 4)]
      .filter(Boolean).join(' · '),
    cover: https(b.cover) || null,
    link: https(b.link) || `https://www.yes24.com/product/goods/${b.itemId}`,
  }));
}

/* ── 만화규장각 Open API: 연재 웹툰 (하루 1,000회) ── */
type KmasItem = { prdctNm?: string; title?: string; pictrWritrNm?: string; sntncWritrNm?: string; pltfomCdNm?: string | null;
  fnshYn?: string | null; mainGenreCdNm?: string | null; imageDownloadUrl?: string | null };

async function kmasWebtoons(q: string): Promise<Hit[]> {
  const key = process.env.KMAS_KEY?.trim();
  if (!key) return [];
  const u = new URL('https://www.kmas.or.kr/openapi/search/bookAndWebtoonList');
  u.searchParams.set('prvKey', key);
  u.searchParams.set('listSeCd', '1');
  u.searchParams.set('title', q);
  u.searchParams.set('pageNo', '1');
  u.searchParams.set('viewItemCnt', '50');
  try {
    const r = await fetchWithTimeout(u.toString(), { headers: { accept: 'application/json' } }, 6000);
    if (!r.ok) return [];
    const body = (await r.json()) as { result?: { resultState?: string }; itemList?: KmasItem[] };
    if (body.result?.resultState !== 'success') return [];
    const seen = new Set<string>();
    const norm = (x: string) => x.replace(/[\s\p{P}]/gu, '').toLowerCase();
    const nq = norm(q);
    return (body.itemList || [])
      .filter((it) => it.pltfomCdNm) // 플랫폼이 있는 것 = 연재 웹툰 (단행본은 예스24에서)
      .map((it) => {
        const title = decode(it.prdctNm || it.title || '');
        const people = [...new Set([it.sntncWritrNm, it.pictrWritrNm].filter(Boolean).map((x) => decode(x!)))].join(' / ');
        const done = it.fnshYn === 'Y' ? '완결' : it.fnshYn === 'N' ? '연재 중' : '';
        return {
          hit: {
            title, creator: people,
            sub: ['웹툰', it.pltfomCdNm, done, it.mainGenreCdNm].filter(Boolean).join(' · '),
            cover: https((it.imageDownloadUrl || '').replace(':443/', '/')) || null,
            link: null,
          } as Hit,
          s: norm(title) === nq ? 2 : norm(title).startsWith(nq) ? 1 : 0,
        };
      })
      .filter(({ hit }) => { const k = `${hit.title}|${hit.sub}`; if (seen.has(k)) return false; seen.add(k); return true; })
      .sort((a, b) => b.s - a.s)
      .map((x) => x.hit)
      .slice(0, 15);
  } catch {
    return [];
  }
}

/** 웹툰·만화 장독: 연재 웹툰(만화규장각) 먼저, 그다음 단행본(예스24) */
async function comics(q: string): Promise<Hit[]> {
  const [w, b] = await Promise.all([kmasWebtoons(q), books(q).catch(() => [] as Hit[])]);
  if (!w.length && !b.length) return books(q);
  return [...w, ...b];
}

async function books(q: string): Promise<Hit[]> {
  const y = await yes24Books(q);
  if (y) return y;
  return kakaoBooks(q);
}

/* ── TMDB ── */
type TmdbItem = { id: number; title?: string; name?: string; original_title?: string; original_name?: string;
  release_date?: string; first_air_date?: string; poster_path?: string | null };

async function tmdb(q: string, kind: 'movie' | 'tv'): Promise<Hit[]> {
  // 붙여넣을 때 섞여 들어가기 쉬운 공백·따옴표·'Bearer ' 접두어는 떼어내요.
  const token = need('TMDB_TOKEN', 'TMDB').trim().replace(/^["']|["']$/g, '').replace(/^Bearer\s+/i, '').trim();
  const u = new URL(`https://api.themoviedb.org/3/search/${kind}`);
  u.searchParams.set('query', q);
  u.searchParams.set('language', 'ko-KR');
  u.searchParams.set('include_adult', 'false');
  const headers: Record<string, string> = { accept: 'application/json' };
  // 긴 "API Read Access Token"이면 헤더로, 짧은 "API Key"면 주소에 넣어요.
  if (token.length > 40) headers.Authorization = `Bearer ${token}`;
  else u.searchParams.set('api_key', token);
  const r = await fetchWithTimeout(u.toString(), { headers });
  if (r.status === 401) throw new HttpError(503, 'TMDB 검색을 준비하고 있어요. 잠시만 ‘표지 넣기’ 탭으로 담아주세요.');
  if (!r.ok) throw new HttpError(502, `TMDB 오류 (${r.status})`);
  const data = (await r.json()) as { results?: TmdbItem[] };
  // 포스터가 있고 제목이 검색어와 같은 작품을 위로
  const norm = (x: string) => x.replace(/\s/g, '').toLowerCase();
  const nq = norm(q);
  const list = (data.results || []).slice().sort((a, b) => {
    const score = (it: TmdbItem) => (it.poster_path ? 2 : 0) + (norm(it.title || it.name || '') === nq ? 4 : 0);
    return score(b) - score(a);
  });
  return list.slice(0, 20).map((it) => {
    const title = it.title || it.name || '';
    const orig = it.original_title || it.original_name || '';
    const year = (it.release_date || it.first_air_date || '').slice(0, 4);
    return {
      title,
      creator: '',
      sub: [year, orig && orig !== title ? orig : ''].filter(Boolean).join(' · '),
      cover: it.poster_path ? `https://image.tmdb.org/t/p/w342${it.poster_path}` : null,
      link: `https://www.themoviedb.org/${kind}/${it.id}`,
    };
  });
}

export default async function handler(req: Req, res: Res) {
  const type = one(req.query.type);
  const q = one(req.query.q);
  try {
    if (!q) throw new HttpError(400, '검색어를 넣어주세요.');
    if (q.length > 100) throw new HttpError(400, '검색어가 너무 길어요.');
    let hits: Hit[];
    switch (type) {
      case 'book': case 'webnovel': case 'free': hits = await books(q); break;
      case 'comic': hits = await comics(q); break;
      case 'movie': hits = await tmdb(q, 'movie'); break;
      case 'drama': case 'variety': hits = await tmdb(q, 'tv'); break;
      default: throw new HttpError(400, '이 종류는 검색 대신 표지 넣기로 담아요.');
    }
    res.setHeader('Cache-Control', 's-maxage=3600, stale-while-revalidate=86400');
    res.status(200).json({ hits });
  } catch (e) {
    const err = e instanceof HttpError ? e : new HttpError(500, '검색 중 문제가 생겼어요.');
    res.status(err.status).json({ error: err.message });
  }
}
