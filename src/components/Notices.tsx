import { Fragment, useEffect, useState, type ReactNode } from 'react';
import { supabase } from '../lib/supabase';

/** 공지사항 게시판: Supabase notices 표의 글을 고정 글 먼저, 그다음 날짜 오름차순으로 5개씩 보여줘요. */
export type NoticePost = { id: string; title: string; body: string; pinned: boolean; created_at: string };

const SEEN = 'jangdokdae-notices-seen';

export function useNotices() {
  const [posts, setPosts] = useState<NoticePost[] | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!supabase) { setPosts([]); return; }
    let alive = true;
    supabase
      .from('notices')
      .select('id,title,body,pinned,created_at')
      .order('pinned', { ascending: false })
      .order('created_at', { ascending: true })
      .limit(200)
      .then(({ data, error }) => {
        if (!alive) return;
        // 표가 아직 없으면(설치 전) 빈 게시판으로 보여줘요.
        if (error) { setFailed(!/PGRST205|42P01/.test(`${error.code} ${error.message}`)); setPosts([]); } else setPosts((data as NoticePost[]) || []);
      }, () => { if (alive) { setFailed(true); setPosts([]); } });
    return () => { alive = false; };
  }, []);
  return { posts, failed };
}

const latest = (posts: NoticePost[]) => posts.reduce((m, p) => (p.created_at > m ? p.created_at : m), '');

/** 아직 안 읽은 새 글이 있는지 */
export function hasUnread(posts: NoticePost[] | null) {
  if (!posts?.length) return false;
  let seen = '';
  try { seen = localStorage.getItem(SEEN) || ''; } catch { /* 무시 */ }
  return latest(posts) > seen;
}

export function markRead(posts: NoticePost[]) {
  try { if (posts.length) localStorage.setItem(SEEN, latest(posts)); } catch { /* 무시 */ }
}

const fmt = (iso: string) => {
  const d = new Date(iso);
  return `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}`;
};

const PER_PAGE = 5;

export function NoticeList({ posts, failed }: { posts: NoticePost[] | null; failed: boolean }) {
  const [seenBefore] = useState(() => { try { return localStorage.getItem(SEEN) || ''; } catch { return ''; } });
  const [page, setPage] = useState(0);
  useEffect(() => { if (posts) markRead(posts); }, [posts]);

  if (!posts) return <p className="hint">불러오는 중…</p>;
  if (failed) return <p className="hint">공지사항을 불러오지 못했어요. 잠시 후 다시 열어주세요.</p>;
  if (!posts.length) return <p className="hint">아직 올라온 공지가 없어요.</p>;
  const pages = Math.ceil(posts.length / PER_PAGE);
  const cur = Math.min(page, pages - 1);
  const shown = posts.slice(cur * PER_PAGE, cur * PER_PAGE + PER_PAGE);
  return (
    <>
      <ul className="notice-list">
        {shown.map((p, i) => (
          <li key={p.id}>
            <details open={i === 0}>
              <summary>
                <span className="nl-title">
                  {p.pinned && <span className="pill nl-pin">고정</span>}
                  {p.title}
                  {p.created_at > seenBefore && <span className="nl-new" aria-label="새 글">N</span>}
                </span>
                <time dateTime={p.created_at}>{fmt(p.created_at)}</time>
              </summary>
              <NoticeBody text={p.body} />
            </details>
          </li>
        ))}
      </ul>
      {pages > 1 && (
        <nav className="nl-pages" aria-label="공지사항 페이지">
          <button type="button" disabled={cur === 0} onClick={() => setPage(cur - 1)} aria-label="이전 페이지">‹</button>
          {Array.from({ length: pages }, (_, k) => (
            <button key={k} type="button" className={k === cur ? 'on' : ''} aria-current={k === cur ? 'page' : undefined}
              onClick={() => setPage(k)}>{k + 1}</button>
          ))}
          <button type="button" disabled={cur === pages - 1} onClick={() => setPage(cur + 1)} aria-label="다음 페이지">›</button>
        </nav>
      )}
    </>
  );
}

/** **굵게** 표시만 지원해요. */
function inline(t: string): ReactNode {
  return t.split(/(\*\*[^*]+\*\*)/g).map((part, i) =>
    part.startsWith('**') && part.endsWith('**') && part.length > 4 ? <b key={i}>{part.slice(2, -2)}</b> : <Fragment key={i}>{part}</Fragment>);
}

const IMG = /^!\[([^\]]*)\]\((\/[^)\s]*|https:\/\/[^)\s]+)\)$/;

/** 본문: 일반 줄은 그대로, `![설명](/notices/사진.png)` 줄은 사진으로 보여줘요. */
function NoticeBody({ text }: { text: string }) {
  const blocks: ReactNode[] = [];
  let buf: string[] = [];
  const flush = () => {
    const t = buf.join('\n').replace(/^\n+|\n+$/g, '');
    if (t) blocks.push(<p key={blocks.length} className="nl-body">{inline(t)}</p>);
    buf = [];
  };
  for (const line of text.split('\n')) {
    const m = line.trim().match(IMG);
    if (m) {
      flush();
      blocks.push(
        <figure key={blocks.length} className="nl-fig">
          <img src={m[2]} alt={m[1]} loading="lazy" />
          {m[1] && <figcaption>{m[1]}</figcaption>}
        </figure>,
      );
    } else buf.push(line);
  }
  flush();
  return <div className="nl-content">{blocks}</div>;
}
