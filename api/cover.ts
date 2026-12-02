// 링크로 표지 가져오기: GET /api/cover?url=https://ridibooks.com/books/123
// 작품 페이지의 대표 이미지(og:image)와 제목을 읽어요. 아무 주소나 열지 않도록 허용한 사이트만 받아요.
import { HttpError, decode, fetchWithTimeout, https, one, type Req, type Res } from './_lib.js';

const ALLOWED = [
  'ridibooks.com', 'lezhin.com', 'bomtoon.com', 'kyobobook.co.kr', 'aladin.co.kr', 'yes24.com',
  'comic.naver.com', 'series.naver.com', 'page.kakao.com', 'webtoon.kakao.com', 'millie.co.kr',
  'onestory.co.kr', 'toptoon.com', 'mrblue.com', 'kopis.or.kr', // 왓챠는 자동 수집 금지라 빼요
  'interpark.com', 'nol.com', 'yanolja.com', 'ticketlink.co.kr', 'playdb.co.kr', 'themusical.co.kr', 'sac.or.kr',
  // 영화·드라마·예능: OTT와 영화 정보 사이트 작품 페이지
  'netflix.com', 'tving.com', 'wavve.com', 'coupangplay.com', 'disneyplus.com', 'laftel.net', 'kinolights.com',
  'primevideo.com', 'serieson.naver.com', 'cgv.co.kr', 'lottecinema.co.kr', 'megabox.co.kr',
];
const allowed = (host: string) => ALLOWED.some((d) => host === d || host.endsWith(`.${d}`));

function meta(html: string, prop: string) {
  const re1 = new RegExp(`<meta[^>]+(?:property|name)=["']${prop}["'][^>]*content=["']([^"']+)["']`, 'i');
  const re2 = new RegExp(`<meta[^>]+content=["']([^"']+)["'][^>]*(?:property|name)=["']${prop}["']`, 'i');
  return decode(html.match(re1)?.[1] || html.match(re2)?.[1] || '');
}

export default async function handler(req: Req, res: Res) {
  try {
    let url: URL;
    try {
      url = new URL(one(req.query.url));
    } catch {
      throw new HttpError(400, '주소 형식이 맞지 않아요.');
    }
    if (!/^https?:$/.test(url.protocol)) throw new HttpError(400, '주소는 https://로 시작해야 해요.');
    if (!allowed(url.hostname)) throw new HttpError(400, '이미지 주소가 아니거나 아직 지원하지 않는 사이트예요. 이미지를 길게 눌러 ‘이미지 주소 복사’로 받은 주소를 넣어주세요.');

    // 리디: 주소의 도서 번호로 표지 주소를 바로 만들 수 있어요.
    const ridi = url.hostname.endsWith('ridibooks.com') && url.pathname.match(/\/books\/(\d+)/);
    let cover: string | null = ridi ? `https://img.ridicdn.net/cover/${ridi[1]}/xxlarge` : null;
    let title = '';
    let creator = '';

    try {
      const r = await fetchWithTimeout(url.toString(), {
        headers: { 'user-agent': 'Mozilla/5.0 (compatible; JangdokdaeCover/1.0)', 'accept-language': 'ko-KR,ko;q=0.9' },
        redirect: 'follow',
      }, 7000);
      const html = (await r.text()).slice(0, 600_000);
      title = meta(html, 'og:title') || decode(html.match(/<title>([\s\S]*?)<\/title>/i)?.[1] || '');

      // 레진: "제목 [연재] - 작가 - 웹툰 - 레진코믹스", 표지는 세로형(tall) 이미지
      if (url.hostname.endsWith('lezhin.com')) {
        const parts = title.split(' - ');
        if (parts.length >= 3) { title = parts[0]; creator = parts[1]; }
        title = title.replace(/\s*\[[^\]]*\]\s*$/, '');
        const tall = html.match(/https:\/\/ccdn\.lezhin\.com\/v2\/comics\/\d+\/images\/tall\.(?:webp|jpg)/);
        if (tall) cover = `${tall[0]}?width=600`;
      }

      // 공연 예매 페이지: "뮤지컬 〈제목〉 부제 뮤지컬 일정 및 예매 | NOL 티켓" → "제목 부제"
      if (/yanolja\.com|interpark\.com|ticketlink\.co\.kr|sac\.or\.kr/.test(url.hostname)) {
        title = title.split(/\s+\|\s+/)[0]
          .replace(/\s*(뮤지컬|연극|콘서트|공연|클래식|오페라|무용)?\s*일정 및 예매.*$/, '')
          .replace(/^(뮤지컬|연극|콘서트)\s+/, '')
          .replace(/[〈<《]([^〉>》]+)[〉>》]/, '$1')
          .trim();
      }
      title = title.replace(/\s*[-|:]\s*(리디|RIDI|레진코믹스|봄툰|교보문고|알라딘|YES24|네이버.*|카카오.*)$/i, '').trim();
      // OTT: "소년심판 | 넷플릭스 공식 사이트", "… 시청 | 디즈니+", "… | TVING" → 제목만
      if (/netflix|tving|wavve|coupangplay|disneyplus|laftel|kinolights|primevideo|serieson|watcha|cgv|lottecinema|megabox/.test(url.hostname)) {
        title = title.split(/\s+[|｜ㅣ]\s+/)[0]
          .replace(/,?\s*지금\s*시청하세요\.?$/, '')
          .replace(/\s*\(\d{4}\)\s*(평점|정보|리뷰)?\s*$/, '')
          .replace(/\s*(시청하기|시청|보기|다시보기|전체\s*회차|무료\s*보기)\s*$/, '')
          .replace(/^(넷플릭스|Netflix|티빙|TVING|웨이브|wavve|쿠팡플레이|디즈니\+|라프텔|키노라이츠|왓챠)\s*[-:]?\s*/i, '')
          .trim();
      }
      if (/^(리디|RIDI|ridibooks|레진코믹스|봄툰.*|교보문고|알라딘|YES24|네이버 ?(웹툰|시리즈)|카카오페이지|카카오웹툰)$/i.test(title)) title = '';
      const og = meta(html, 'og:image');
      // 사이트 공통 공유 이미지(로고·배너)는 표지가 아니에요.
      const generic = /ogImage\.png|meta-image|ogtag_|sns-share|\/common\/|logo|default|\/profile\/wavve/i;
      if (!cover && og && !generic.test(og)) cover = https(new URL(og, url).toString());
    } catch {
      if (!cover) throw new HttpError(502, '페이지를 열지 못했어요. 표지를 캡처해서 ‘사진’으로 올려주세요.');
    }
    if (!cover) throw new HttpError(404, '이 사이트는 표지를 자동으로 가져올 수 없어요. 표지를 캡처해서 ‘사진’으로 올려주세요.');
    res.setHeader('Cache-Control', 's-maxage=86400');
    res.status(200).json({ cover, title, creator });
  } catch (e) {
    const err = e instanceof HttpError ? e : new HttpError(500, '표지를 가져오는 중 문제가 생겼어요.');
    res.status(err.status).json({ error: err.message });
  }
}
