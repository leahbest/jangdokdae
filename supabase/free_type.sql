-- 장독 종류에 '자유'(free) 추가. SQL Editor(역할: postgres)에서 한 번 실행하세요.
alter table public.jars drop constraint if exists jars_type_check;
alter table public.jars add constraint jars_type_check
  check (type in ('book','webnovel','comic','movie','drama','variety','musical','play','free'));
