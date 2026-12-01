import { useEffect, useState } from 'react';
import type { Item, Jar, JarType } from '../lib/types';
import { Sheet } from './ui';
import { Cover } from './visuals';

/** 할머니의 선물: 제작자가 미리 담가둔 도장깨기 시리즈 (public/gifts/*.json) */
export type Gift = { id: string; name: string; jar_name: string; type: JarType; note: string; count: number; preview: string[] };
type GiftItem = Pick<Item, 'title' | 'creator' | 'sub' | 'cover_url' | 'source_url'>;

/** 할머니 그림. 그림 파일(/gifts/grandma.png)이 생기면 그걸, 없으면 임시 얼굴을 보여줘요. */
export function Grandma({ size = 56 }: { size?: number }) {
  const [ok, setOk] = useState(true);
  return ok ? (
    <img className="grandma" src="/gifts/grandma.png" alt="" width={size} height={size} onError={() => setOk(false)} />
  ) : (
    <span className="grandma grandma-temp" style={{ width: size, height: size, fontSize: size * 0.6 }} aria-hidden="true">👵</span>
  );
}

export function GiftSheet({ jars, onClose, onReceive, onOpenJar }: {
  jars: Jar[]; onClose: () => void;
  onReceive: (g: Gift, items: GiftItem[]) => void; onOpenJar: (id: string) => void;
}) {
  const [gifts, setGifts] = useState<Gift[] | null>(null);
  const [err, setErr] = useState('');
  const [pick, setPick] = useState<Gift | null>(null);
  const [items, setItems] = useState<GiftItem[] | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    fetch('/gifts/index.json').then((r) => r.json()).then(setGifts, () => setErr('선물 보따리를 열지 못했어요. 잠시 후 다시 열어주세요.'));
  }, []);
  useEffect(() => {
    if (!pick) { setItems(null); return; }
    let alive = true;
    fetch(`/gifts/${pick.id}.json`).then((r) => r.json()).then((d) => alive && setItems(d), () => alive && setErr('목록을 불러오지 못했어요.'));
    return () => { alive = false; };
  }, [pick]);

  const owned = (g: Gift) => jars.find((j) => j.name === g.jar_name);

  if (pick) {
    const mine = owned(pick);
    return (
      <Sheet onClose={onClose} label={pick.name}>
        <button type="button" className="link gift-back" onClick={() => { setPick(null); setErr(''); }}>← 선물 보따리</button>
        <h2>{pick.name}</h2>
        <div className="gift-note"><Grandma size={44} /><p>“{pick.note}”</p></div>
        <p className="hint">{pick.count}권 · 받으면 새 장독 ‘{pick.jar_name}’에 모두 흑백으로 담겨요.</p>
        <div className="gift-grid">
          {(items || []).slice(0, 12).map((it, i) => <Cover key={i} it={it} className="todo" />)}
          {!items && <p className="hint">목록을 펼치는 중…</p>}
        </div>
        {items && items.length > 12 && <p className="hint gift-more">외 {items.length - 12}권</p>}
        {err && <p className="err">{err}</p>}
        <div className="sheet-actions">
          {mine ? (
            <>
              <button className="ghost" type="button" disabled={busy || !items}
                onClick={() => { setBusy(true); onReceive(pick, items!); }}>한 번 더 받기</button>
              <button className="primary" type="button" onClick={() => onOpenJar(mine.id)}>받은 장독 보기</button>
            </>
          ) : (
            <button className="primary" type="button" disabled={busy || !items}
              onClick={() => { setBusy(true); onReceive(pick, items!); }}>{busy ? '담는 중…' : '내 장독대에 들이기'}</button>
          )}
        </div>
        {mine && <p className="hint">이미 받은 선물이에요. 한 번 더 받으면 같은 장독이 하나 더 생겨요.</p>}
      </Sheet>
    );
  }

  return (
    <Sheet onClose={onClose} label="할머니의 선물">
      <div className="gift-head">
        <Grandma size={64} />
        <div>
          <h2>할머니의 선물</h2>
          <p className="lead">“얘야, 할미가 장독 몇 개 미리 담가놨다. 마음에 드는 걸로 골라 가거라.”</p>
        </div>
      </div>
      {err && <p className="err">{err}</p>}
      {!gifts && !err && <p className="hint">보따리 푸는 중…</p>}
      <ul className="gift-list">
        {(gifts || []).map((g) => (
          <li key={g.id}>
            <button type="button" onClick={() => setPick(g)}>
              <span className="gift-covers" aria-hidden="true">
                {g.preview.map((u, i) => <img key={i} src={u} alt="" referrerPolicy="no-referrer" />)}
              </span>
              <span className="gift-text">
                <b>{g.name}</b>
                <small>{g.count}권{owned(g) ? ' · 받았어요 ✓' : ''}</small>
              </span>
              <span className="gift-go" aria-hidden="true">›</span>
            </button>
          </li>
        ))}
      </ul>
    </Sheet>
  );
}

/** 오른쪽 아래 한 국자 뜨기 위에 놓이는 선물 버튼 아이콘 */
export function GiftIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3.5" y="9" width="17" height="11" rx="2" />
      <path d="M2.5 9h19M12 9v11M12 9c-1.5-3-5-4-5.5-1.8C6 9 9.5 9 12 9zm0 0c1.5-3 5-4 5.5-1.8C18 9 14.5 9 12 9z" />
    </svg>
  );
}
