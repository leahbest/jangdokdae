-- 할머니한테 떼쓰기 (문의·요청·피드백)
-- SQL Editor(역할: postgres)에서 한 번 실행하세요.
-- 받은 글 보기: Table Editor → feedback (최신 글이 아래에 쌓여요. created_at으로 정렬해서 보세요)

create table if not exists public.feedback (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete set null,
  username text check (char_length(username) <= 20),
  kind text not null default '기타' check (kind in ('문의','요청','불편','칭찬','기타')),
  message text not null check (char_length(message) between 1 and 1000),
  page text check (char_length(page) <= 200),
  done boolean not null default false,
  created_at timestamptz not null default now()
);
-- 탈퇴해도 글은 남도록 user_id는 비울 수 있게
alter table public.feedback alter column user_id drop not null;

alter table public.feedback enable row level security;
-- 로그인한 이용자는 '보내기'만 할 수 있고, 남의 글은 물론 자기 글도 읽을 수 없어요.
drop policy if exists "send own feedback" on public.feedback;
create policy "send own feedback" on public.feedback for insert to authenticated
  with check (user_id = auth.uid());

grant usage on schema public to authenticated;
grant insert on public.feedback to authenticated;

-- 최근 글 보기:
-- select created_at, username, kind, message from public.feedback order by created_at desc limit 50;
-- 처리 완료 표시:
-- update public.feedback set done = true where id = '...';
