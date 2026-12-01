import { useCallback, useEffect, useMemo, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { supabase } from './lib/supabase';
import { LocalStore, SupabaseStore, type Store } from './lib/store';
import { deleteAccount, regenerateCode, signOut, usernameOf } from './lib/auth';
import { useJangdok } from './lib/useJangdok';
import type { Item } from './lib/types';
import { stats } from './lib/types';
import { Sheet, ToastProvider, useToast } from './components/ui';
import { LadleIcon, Logo } from './components/visuals';
import {
  AddSheet, CoverSheet, CrackSheet, ItemMenuSheet, JarMenuSheet, LadleSheet, MemoSheet, NewJarSheet, RatingSheet,
} from './components/sheets';
import { HelpSheet } from './components/Help';
import { GiftSheet } from './components/Gifts';
import { AnnouncementBar } from './components/Announcement';
import { Home } from './screens/Home';
import { JarScreen } from './screens/JarScreen';
import { Report } from './screens/Report';
import { AuthScreen, RecoveryCode } from './screens/Auth';
import { Landing } from './screens/Landing';
import { NoticeList, hasUnread, useNotices, type NoticePost } from './components/Notices';
import { adoptAccountSettings, updateSettings, useSettings } from './lib/settings';
import { PleadPane } from './components/Plead';

export default function App() {
  return (
    <ToastProvider>
      <Root />
    </ToastProvider>
  );
}

function Root() {
  const local = useMemo(() => (supabase ? null : new LocalStore()), []);
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  const [code, setCode] = useState<string | null>(null);
  // 로그인 전: #signup / #login 이면 가입·로그인 화면, 아니면 소개 첫 화면
  const [hash, setHash] = useState(() => location.hash.replace(/^#/, ''));
  useEffect(() => {
    const on = () => setHash(location.hash.replace(/^#/, ''));
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  const go = (h: string) => { location.hash = h; window.scrollTo(0, 0); };

  useEffect(() => {
    if (!supabase) return;
    supabase.auth.getSession().then(({ data }) => { setSession(data.session); adoptAccountSettings(data.session?.user.user_metadata); });
    const { data } = supabase.auth.onAuthStateChange((e, s) => { setSession(s); if (e === 'SIGNED_IN') adoptAccountSettings(s?.user.user_metadata); });
    return () => data.subscription.unsubscribe();
  }, []);

  const cloud = useMemo(() => (supabase && session ? new SupabaseStore(supabase) : null), [session?.user.id]); // eslint-disable-line react-hooks/exhaustive-deps

  let screen;
  if (local) screen = <Main store={local} account={null} onShowCode={setCode} />;
  else if (code) screen = <RecoveryCode code={code} onDone={() => setCode(null)} />;
  else if (session === undefined) screen = <main className="loading">장독대를 여는 중…</main>;
  else if ((!session || !cloud) && (hash === 'signup' || hash === 'login'))
    screen = <AuthScreen key={hash} initialMode={hash} onSignedUp={setCode} onBack={() => go('')} />;
  else if (!session || !cloud) screen = <Landing onStart={() => go('signup')} onLogin={() => go('login')} />;
  else screen = <Main key={session.user.id} store={cloud} account={usernameOf(session.user.email)} onShowCode={setCode} />;
  return (
    <>
      <AnnouncementBar />
      {screen}
    </>
  );
}

type Route = { name: 'home'; tab: 'active' | 'broken' } | { name: 'report' } | { name: 'jar'; id: string };
function parse(h: string): Route {
  h = h.replace(/^#/, '');
  if (h === 'broken') return { name: 'home', tab: 'broken' };
  if (h === 'report') return { name: 'report' };
  if (h.startsWith('jar-')) return { name: 'jar', id: h.slice(4) };
  return { name: 'home', tab: 'active' };
}

type SheetState =
  | { k: 'newJar' } | { k: 'item'; id: string } | { k: 'rate'; id: string } | { k: 'memo'; id: string } | { k: 'cover'; id: string }
  | { k: 'jarMenu' } | { k: 'crack'; jarId: string } | { k: 'add' } | { k: 'ladle' } | { k: 'gift' } | { k: 'account' } | { k: 'help' } | null;

function Main({ store, account, onShowCode }: { store: Store; account: string | null; onShowCode: (c: string) => void }) {
  const toast = useToast();
  const onError = useCallback((m: string) => toast.show(m), [toast]);
  const data = useJangdok(store, onError);
  const [route, setRoute] = useState<Route>(() => parse(location.hash));
  const [sheet, setSheetRaw] = useState<SheetState>(null);
  const [focusId, setFocusId] = useState<string | null>(null);
  const notices = useNotices();
  const [noticeSeen, setNoticeSeen] = useState(false);
  const unread = !noticeSeen && hasUnread(notices.posts);

  // 처음 들어온 사람에게는 이용방법을 한 번 보여줘요.
  useEffect(() => {
    try {
      if (!localStorage.getItem('jangdokdae-help-seen')) setSheetRaw({ k: 'help' });
    } catch { /* 저장소를 못 쓰면 그냥 넘어가요 */ }
  }, []);

  useEffect(() => {
    const on = () => { setRoute(parse(location.hash)); setFocusId(null); };
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  const nav = (h: string) => {
    if (location.hash.replace(/^#/, '') === h) return;
    location.hash = h;
    window.scrollTo(0, 0);
  };
  const openSheet = (s: SheetState) => { toast.clear(); setSheetRaw(s); };
  const close = () => setSheetRaw(null);

  const jars = data.jars;
  if (!jars) {
    return (
      <main className="loading">
        {data.loadError ? (
          <>
            <p>장독대를 불러오지 못했어요. 인터넷 연결을 확인해주세요.</p>
            <button className="ghost" type="button" onClick={data.reload}>다시 시도</button>
          </>
        ) : '장독대를 여는 중…'}
      </main>
    );
  }

  const findItem = (id: string) => jars.flatMap((j) => j.items).find((i) => i.id === id);
  const jar = route.name === 'jar' ? jars.find((j) => j.id === route.id) : undefined;
  const view: Route = route.name === 'jar' && !jar ? { name: 'home', tab: 'active' } : route;

  const toggle = (it: Item) => {
    const j = jars.find((x) => x.id === it.jar_id)!;
    const nowDone = !it.done_at;
    data.setDone(it.id, nowDone);
    if (j.broken_at && !nowDone) {
      data.unbreakJar(j.id);
      toast.show('남은 게 생겨서 장독대에 다시 놓았어요');
      return;
    }
    if (nowDone) {
      const left = stats(j).left - 1;
      toast.show(left ? '완료했어요!' : '장독을 다 비웠어요!', {
        label: it.rating ? '별점 바꾸기' : '별점 남기기',
        fn: () => openSheet({ k: 'rate', id: it.id }),
      });
    }
  };

  const header = (
    <header className="top">
      {view.name === 'jar' ? (
        <button className="back" type="button" onClick={() => nav(jar!.broken_at ? 'broken' : '')}>← {jar!.broken_at ? '깬 장독' : '장독대'}</button>
      ) : (
        <button className="logo" type="button" onClick={() => nav('')}><Logo /><b>장독대</b></button>
      )}
      <div className="head-actions">
        {view.name === 'home' && <button className="ghost" type="button" onClick={() => nav('report')} aria-label="이달의 리포트"><span className="wide-only">이달의 </span>리포트</button>}
        <button className="icon-btn help-btn" type="button" onClick={() => openSheet({ k: 'help' })} aria-label="이용방법">?</button>
        <button className="ghost account-btn" type="button" onClick={() => openSheet({ k: 'account' })}>{account ?? '체험 모드'}{unread && <span className="dot" aria-label="새 공지" />}</button>
      </div>
    </header>
  );

  const s = sheet;
  const sItem = s && 'id' in s ? findItem(s.id) : undefined;

  return (
    <>
      {!account && (
        <div className="notice" role="note">
          <span>체험 모드예요. 계정 없이 이 기기에만 저장돼요.</span>
        </div>
      )}
      <main className="wrap">
        {view.name === 'report' ? (
          <Report jars={jars} onBack={() => nav('')} />
        ) : (
          <>
            {header}
            {view.name === 'home' ? (
              <Home jars={jars} tab={view.tab} nav={nav} onNewJar={() => openSheet({ k: 'newJar' })} />
            ) : (
              <JarScreen
                key={jar!.id}
                jar={jar!}
                focusId={focusId}
                onToggle={toggle}
                onMove={(itemId, dir) => data.move(jar!.id, itemId, dir)}
                onItemMenu={(it) => openSheet({ k: 'item', id: it.id })}
                onAdd={() => openSheet({ k: 'add' })}
                onJarMenu={() => openSheet({ k: 'jarMenu' })}
                onCrack={() => { data.breakJar(jar!.id); openSheet({ k: 'crack', jarId: jar!.id }); nav(''); }}
              />
            )}
          </>
        )}
      </main>

      {view.name !== 'report' && (
        <button className="fab fab-gift" type="button" onClick={() => openSheet({ k: 'gift' })} aria-label="할머니의 선물">
          할머니의 선물
        </button>
      )}
      {view.name !== 'report' && (
        <button className="fab" type="button" onClick={() => openSheet({ k: 'ladle' })} aria-label="모든 장독에서 한 국자 뜨기">
          <LadleIcon />한 국자 뜨기
        </button>
      )}

      {s?.k === 'newJar' && (
        <NewJarSheet onClose={close} onCreate={(name, type) => { const id = data.createJar(name, type); close(); nav(`jar-${id}`); }} />
      )}
      {s?.k === 'item' && sItem && (
        <ItemMenuSheet
          it={sItem}
          jar={jars.find((j) => j.id === sItem.jar_id)!}
          onClose={close}
          onRate={() => openSheet({ k: 'rate', id: sItem.id })}
          onMemo={() => openSheet({ k: 'memo', id: sItem.id })}
          onCover={() => openSheet({ k: 'cover', id: sItem.id })}
          onRemove={() => { data.removeItem(sItem.id); close(); toast.show('장독에서 뺐어요'); }}
        />
      )}
      {s?.k === 'rate' && sItem && (
        <RatingSheet it={sItem} onClose={close} onRate={(n) => { data.rate(sItem.id, n); close(); toast.show(n ? `별점 ${n}점을 남겼어요` : '별점을 지웠어요'); }} />
      )}
      {s?.k === 'memo' && sItem && (
        <MemoSheet it={sItem} onClose={close} onSave={(m) => { data.memo(sItem.id, m); close(); toast.show(m ? '메모를 남겼어요' : '메모를 지웠어요'); }} />
      )}
      {s?.k === 'cover' && sItem && (
        <CoverSheet it={sItem} onClose={close} onSave={(c) => { data.setCover(sItem.id, c); close(); toast.show('표지를 바꿨어요'); }} />
      )}
      {s?.k === 'jarMenu' && jar && (
        <JarMenuSheet
          jar={jar}
          onClose={close}
          onRename={(name) => { data.renameJar(jar.id, name); close(); }}
          onUnbreak={() => { data.unbreakJar(jar.id); close(); nav(''); toast.show('장독대에 다시 놓았어요'); }}
          onTidy={() => { const tab = jar.broken_at ? 'broken' : ''; data.deleteJar(jar.id); close(); nav(tab); toast.show('장독을 치웠어요'); }}
        />
      )}
      {s?.k === 'crack' && jars.find((j) => j.id === s.jarId) && (
        <CrackSheet jar={jars.find((j) => j.id === s.jarId)!} onClose={close} onSee={() => { close(); nav('broken'); }} />
      )}
      {s?.k === 'add' && jar && (
        <AddSheet jar={jar} onClose={close} onAdd={(d) => data.addItem(jar.id, d)} />
      )}
      {s?.k === 'ladle' && (
        <LadleSheet jars={jars} onClose={close} onGo={(jarId, itemId) => { close(); setFocusId(itemId); nav(`jar-${jarId}`); setTimeout(() => setFocusId(itemId)); }} />
      )}
      {s?.k === 'gift' && (
        <GiftSheet jars={jars} onClose={close}
          onOpenJar={(id) => { close(); nav(`jar-${id}`); }}
          onReceive={(g, list) => { const id = data.addGiftJar(g.jar_name, g.type, list); close(); nav(`jar-${id}`); toast.show(`🎁 ‘${g.name}’ ${list.length}권을 장독에 담았어요`); }} />
      )}
      {s?.k === 'help' && (
        <HelpSheet onClose={() => { try { localStorage.setItem('jangdokdae-help-seen', '1'); } catch { /* 무시 */ } close(); }} />
      )}
      {s?.k === 'account' && (
        <AccountSheet account={account} notices={notices} unread={unread} onReadNotices={() => setNoticeSeen(true)}
          onClose={close} onShowCode={(c) => { close(); onShowCode(c); }} />
      )}
    </>
  );
}

type AccountProps = {
  account: string | null; notices: { posts: NoticePost[] | null; failed: boolean }; unread: boolean;
  onReadNotices: () => void; onClose: () => void; onShowCode: (c: string) => void;
};

function AccountSheet({ account, notices, unread, onReadNotices, onClose, onShowCode }: AccountProps) {
  const [err, setErr] = useState('');
  const [mode, setMode] = useState<'menu' | 'code' | 'delete' | 'notices' | 'settings' | 'plead'>('menu');
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  if (!account) {
    return (
      <Sheet onClose={onClose} label="체험 모드">
        <h2>체험 모드</h2>
        <p className="lead">지금은 계정 없이 이 브라우저에만 저장하고 있어요. 서버 설정이 연결되면 아이디로 가입해서 휴대폰과 PC에서 함께 쓸 수 있어요.</p>
        <div className="sheet-actions"><button className="primary" type="button" onClick={onClose}>닫기</button></div>
      </Sheet>
    );
  }
  const back = () => { setMode('menu'); setErr(''); setTyped(''); };
  return (
    <Sheet onClose={onClose} label="내 계정">
      <h2>{mode === 'notices' ? '공지사항' : mode === 'settings' ? '설정' : mode === 'plead' ? '할머니한테 떼쓰기' : account}</h2>
      {mode === 'menu' && (
        <>
          <p className="lead">같은 아이디로 로그인하면 휴대폰과 PC에서 같은 장독대를 볼 수 있어요.</p>
          <div className="menu">
            <button type="button" onClick={() => { setMode('notices'); onReadNotices(); }}>📢 공지사항{unread && <span className="dot" aria-label="새 공지" />}</button>
            <button type="button" onClick={() => setMode('settings')}>⚙️ 설정</button>
            <button type="button" onClick={() => setMode('plead')}>🥺 할머니한테 떼쓰기</button>
            <hr className="menu-sep" />
            <button type="button" onClick={() => setMode('code')}>복구 코드 새로 만들기</button>
            <button type="button" onClick={() => { onClose(); signOut(); }}>로그아웃</button>
            <button type="button" className="danger" onClick={() => setMode('delete')}>회원 탈퇴</button>
          </div>
        </>
      )}
      {mode === 'notices' && (
        <>
          <p className="lead">장독대 업데이트 소식을 모아뒀어요.</p>
          <NoticeList posts={notices.posts} failed={notices.failed} />
          <div className="sheet-actions"><button className="ghost" type="button" onClick={back}>← 돌아가기</button></div>
        </>
      )}
      {mode === 'settings' && <SettingsPane onBack={back} />}
      {mode === 'plead' && <PleadPane account={account} onBack={back} />}
      {mode === 'code' && (
        <>
          <p>새 복구 코드를 만들면 예전 코드는 더 이상 쓸 수 없어요.</p>
          {err && <p className="err">{err}</p>}
          <div className="sheet-actions">
            <button className="ghost" type="button" onClick={back}>그만두기</button>
            <button className="primary" type="button" onClick={async () => {
              try { onShowCode(await regenerateCode()); } catch (e) { setErr((e as Error).message); }
            }}>새로 만들기</button>
          </div>
        </>
      )}
      {mode === 'delete' && (
        <form onSubmit={async (e) => {
          e.preventDefault();
          if (typed.trim().toLowerCase() !== account) return;
          setBusy(true); setErr('');
          try { await deleteAccount(); onClose(); } catch (e2) { setErr((e2 as Error).message); setBusy(false); }
        }}>
          <p className="lead">탈퇴하면 장독, 담은 작품, 별점·메모, 올린 표지 사진이 <b>모두 지워지고 되돌릴 수 없어요.</b></p>
          <div className="field">
            <label htmlFor="del-confirm">확인을 위해 아이디 <b>{account}</b>를 입력해주세요</label>
            <input id="del-confirm" autoCapitalize="none" spellCheck={false} value={typed} onChange={(e) => setTyped(e.target.value)} />
          </div>
          {err && <p className="err" role="alert">{err}</p>}
          <div className="sheet-actions">
            <button className="ghost" type="button" onClick={back}>그만두기</button>
            <button className="primary danger-btn" type="submit" disabled={busy || typed.trim().toLowerCase() !== account}>{busy ? '지우는 중…' : '탈퇴하기'}</button>
          </div>
        </form>
      )}
    </Sheet>
  );
}

function SettingsPane({ onBack }: { onBack: () => void }) {
  const st = useSettings();
  return (
    <>
      <p className="lead">휴대폰과 PC에 함께 적용돼요.</p>
      <fieldset className="setting">
        <legend>화면 모드</legend>
        <div className="seg" role="radiogroup">
          {([['system', '기기 설정 따르기'], ['light', '라이트'], ['dark', '다크']] as const).map(([k, l]) => (
            <button key={k} type="button" role="radio" aria-checked={st.theme === k} className={st.theme === k ? 'on' : ''}
              onClick={() => updateSettings({ theme: k })}>{l}</button>
          ))}
        </div>
      </fieldset>
      <fieldset className="setting">
        <legend>표지 색</legend>
        <div className="seg seg-col" role="radiogroup">
          {([['gray-first', '담을 땐 흑백, 다 보면 컬러', '기본'], ['color-first', '담을 땐 컬러, 다 보면 흑백', '']] as const).map(([k, l, tag]) => (
            <button key={k} type="button" role="radio" aria-checked={st.cover === k} className={st.cover === k ? 'on' : ''}
              onClick={() => updateSettings({ cover: k })}>
              <span className={`swatch ${k}`} aria-hidden="true"><i /><i /></span>
              <span>{l}{tag && <small> · {tag}</small>}</span>
            </button>
          ))}
        </div>
      </fieldset>
      <div className="sheet-actions"><button className="ghost" type="button" onClick={onBack}>← 돌아가기</button></div>
    </>
  );
}
