-- 장독대 공지사항 게시판 (아이디 메뉴 → 📢 공지사항)
-- 1) 처음 한 번: 아래 '설치' 부분을 SQL Editor(역할: postgres)에서 실행하세요.

-- ── 설치 ─────────────────────────────────────
create table if not exists public.notices (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 1 and 60),
  body text not null default '' check (char_length(body) <= 3000),
  pinned boolean not null default false,
  published boolean not null default true,
  created_at timestamptz not null default now()
);

alter table public.notices enable row level security;
drop policy if exists "read published notices" on public.notices;
create policy "read published notices" on public.notices for select to anon, authenticated
  using (published and created_at <= now());

grant usage on schema public to anon, authenticated;
grant select on public.notices to anon, authenticated;

-- 첫 글 (원하면 내용을 고쳐서 실행)
insert into public.notices (title, body, pinned) values
('장독대 공지사항을 열었어요',
 E'업데이트 소식은 여기에 모아둘게요.\n\n· 책 검색이 예스24로 바뀌었어요. 표지가 더 크고 선명해요.\n· 설정에서 다크 모드와 표지 색(담을 땐 컬러, 다 보면 흑백)을 고를 수 있어요.', true);

-- ── 새 글 쓰기 ──────────────────────────────
-- Table Editor → notices → Insert row 로 title, body만 적어도 돼요. (줄바꿈은 그대로 보여요)
-- 또는:
-- insert into public.notices (title, body) values ('제목', E'첫 줄\n둘째 줄');

-- ── 글 숨기기 / 고정 풀기 ────────────────────────
-- update public.notices set published = false where title = '제목';
-- update public.notices set pinned = false where pinned;
