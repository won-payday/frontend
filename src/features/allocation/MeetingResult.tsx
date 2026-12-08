import type { AnalysisRun } from '../../api/analysis';
import './meeting-result.css';

const names: Record<string, string> = { PUDDING: '푸딩', WIBEE: '위비', DOOJI: '두지' };
const stages = { OPENING: '발표', CHALLENGE: '반박', REPLY: '재반박' };
type Speech = AnalysisRun['speeches'][number];

function Bubble({ speech }: { speech: Speech }) {
  return <div className="result-speech" data-role={speech.role}>
    {names[speech.role] && <img src={'/payday/' + speech.role.toLowerCase() + '.svg'} alt="" />}
    <div><div className="result-speaker"><strong>{names[speech.role] ?? speech.role}</strong>{speech.stage && <small>{stages[speech.stage]}</small>}</div><p>{speech.message}</p></div>
  </div>;
}

export function MeetingResult({ run, compact = false }: { run: AnalysisRun; compact?: boolean }) {
  const ordered = [...run.speeches].sort((a, b) => (a.seq ?? Number.MAX_SAFE_INTEGER) - (b.seq ?? Number.MAX_SAFE_INTEGER));
  const byId = new Map(ordered.map(speech => [speech.messageId, speech]));
  const links = new Map<string, { label: string; target: string }>();
  for (const opinion of run.opinions) {
    const challenge = opinion.challengeMessageId && byId.get(opinion.challengeMessageId);
    const reply = opinion.replyMessageId && byId.get(opinion.replyMessageId);
    if (challenge && reply && challenge.stage === 'CHALLENGE' && reply.stage === 'REPLY' && challenge.role === opinion.opponentRole) {
      links.set(reply.messageId, { label: (names[challenge.role] ?? challenge.role) + '의 반박에 대한 답변', target: challenge.messageId });
    }
  }
  if (!ordered.length) return null;
  const ready = !compact && run.isCurrent && run.state === 'READY';
  return <section className={'meeting-result' + (compact ? ' is-compact' : '')} aria-label="회의 결과">
    <details className="result-disclosure">
      <summary>
        {ready && <span className="result-friends" aria-hidden="true">{Object.keys(names).map(role => <img key={role} src={'/payday/' + role.toLowerCase() + '.svg'} alt="" />)}</span>}
        <span className="result-summary-copy">{ready && <strong>세 친구의 분석이 끝났어요</strong>}<span><span>친구들의 회의 내용</span> <small>{ordered.length}개 발언</small></span></span>
      </summary>
    <ol className="result-transcript">
      {ordered.map(speech => {
        const link = links.get(speech.messageId);
        return <li key={speech.messageId} id={'result-' + speech.messageId} className="result-turn">
          {link && <a className="result-link-label" href={'#result-' + link.target}>{link.label}</a>}
          <Bubble speech={speech} />
        </li>;
      })}
    </ol>
    </details>
  </section>;
}
