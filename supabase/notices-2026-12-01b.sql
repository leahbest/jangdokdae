-- 12/1 저녁: ① 떼쓰기 '새 글 수'만 알려주는 함수 ② 오늘 업데이트 공지
-- SQL Editor(역할: postgres)에서 한 번에 Run

-- ① 떼쓰기 개수 (내용은 절대 돌려주지 않아요. 매일 아침 확인용)
create or replace function public.feedback_counts()
returns json language sql security definer set search_path = public stable as $$
  select json_build_object(
    'open', (select count(*) from public.feedback where not done),
    'last24h', (select count(*) from public.feedback where created_at > now() - interval '24 hours')
  );
$$;
revoke all on function public.feedback_counts() from public;
grant execute on function public.feedback_counts() to anon, authenticated;

-- ② 공지
insert into public.notices (title, body) values
('🎁 할머니의 선물 · 🥺 할머니한테 떼쓰기가 생겼어요',
E'**🎁 할머니의 선물**\n‘한 국자 뜨기’ 위의 **할머니의 선물** 버튼을 눌러 보세요. 할머니가 미리 담가둔 도장깨기 시리즈를 골라 **새 장독으로 한 번에** 받을 수 있어요.\n\n· 한겨레 턴 시리즈 (11권)\n· 안전가옥 쇼-트 (35권)\n· 민음사 세계문학전집 (497권, 권 번호순)\n\n![할머니의 선물](/notices/gift.png)\n\n받은 책은 모두 흑백으로 담겨요. 다 읽은 책부터 하나씩 콕! 눌러 색을 입혀 주세요. 선물 시리즈는 앞으로 계속 늘려 갈게요.\n\n**🥺 할머니한테 떼쓰기**\n오른쪽 위 **내 아이디 → 할머니한테 떼쓰기**에서 궁금한 점, 불편한 점, 바라는 기능을 보내 주세요. (요청 · 문의 · 불편 · 칭찬 · 기타)\n\n![아이디 메뉴 → 할머니한테 떼쓰기](/notices/plead.png)\n\n보내 주신 글은 만든 사람만 볼 수 있어요. 답장이 필요하면 연락받을 방법을 함께 적어 주세요.\n\n**그 밖에**\n· 공지사항이 5개씩 날짜순으로 정리돼요\n· 책 검색에서 제목이 딱 맞는 책이 먼저 나와요');
