import { useState } from 'react';
import { supabase } from '../lib/supabase';
import { Grandma } from './Gifts';

/** 할머니한테 떼쓰기: 문의·요청·피드백을 Supabase feedback 표로 보내요. (보낸 사람은 다시 읽을 수 없어요) */
const KINDS = ['요청', '문의', '불편', '칭찬', '기타'] as const;
const MAX = 1000;

export function PleadPane({ account, onBack }: { account: string; onBack: () => void }) {
  const [kind, setKind] = useState<(typeof KINDS)[number]>('요청');
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [sent, setSent] = useState(false);

  if (sent) {
    return (
      <div className="plead-done">
        <Grandma size={96} />
        <p className="plead-say">“오냐오냐, 할미가 잘 들었다.<br />꼭 챙겨 보마.”</p>
        <p className="hint">보내주신 내용은 장독대 만든 사람에게 바로 전달됐어요. 고마워요!</p>
        <div className="sheet-actions">
          <button className="ghost" type="button" onClick={() => { setSent(false); setText(''); }}>하나 더 떼쓰기</button>
          <button className="primary" type="button" onClick={onBack}>돌아가기</button>
        </div>
      </div>
    );
  }

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    const message = text.trim();
    if (!message || !supabase) return;
    setBusy(true); setErr('');
    const { error } = await supabase.from('feedback').insert({ kind, message, username: account, page: location.hash.slice(0, 200) || '/' });
    setBusy(false);
    if (error) setErr('보내지 못했어요. 잠시 후 다시 떼써 주세요.');
    else setSent(true);
  };

  return (
    <form onSubmit={send}>
      <Tantrum />
      <div className="gift-note"><Grandma size={44} /><p>“무엇이 필요하냐? 불편한 거, 궁금한 거, 바라는 거 다 말해 보거라.”</p></div>
      <div className="seg plead-kinds" role="radiogroup" aria-label="종류">
        {KINDS.map((k) => (
          <button key={k} type="button" role="radio" aria-checked={kind === k} className={kind === k ? 'on' : ''} onClick={() => setKind(k)}>{k}</button>
        ))}
      </div>
      <div className="field">
        <label htmlFor="plead-text" className="sr-only">떼쓸 내용</label>
        <textarea id="plead-text" rows={6} maxLength={MAX} value={text} onChange={(e) => setText(e.target.value)}
          placeholder="예) 웹툰도 검색으로 담고 싶어요 / 이런 시리즈를 선물로 넣어주세요" />
        <p className="hint plead-count">{text.length} / {MAX}</p>
      </div>
      <p className="hint">답장이 필요하면 연락받을 방법(인스타 아이디 등)을 함께 적어주세요. 아이디 <b>{account}</b>도 같이 전달돼요.</p>
      {err && <p className="err" role="alert">{err}</p>}
      <div className="sheet-actions">
        <button className="ghost" type="button" onClick={onBack}>← 돌아가기</button>
        <button className="primary" type="submit" disabled={busy || !text.trim()}>{busy ? '보내는 중…' : '떼쓰기'}</button>
      </div>
    </form>
  );
}

/** 떼쓰는 아이 그림 (/gifts/tantrum.webp). 파일이 없으면 아무것도 안 보여요. */
function Tantrum() {
  const [ok, setOk] = useState(true);
  if (!ok) return null;
  return <img className="tantrum" src="/gifts/tantrum.webp" alt="" onError={() => setOk(false)} />;
}
