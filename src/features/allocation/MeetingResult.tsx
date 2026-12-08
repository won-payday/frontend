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

export function MeetingResult({ run }: { run: AnalysisRun }) {
  if (!run.speeches.length) return null;
  const byId = new Map(run.speeches.map(speech => [speech.messageId, speech]));
  const used = new Set<string>();
  const conversations = run.opinions.flatMap(opinion => {
    const speeches = [opinion.challengeMessageId, opinion.replyMessageId].flatMap(id => {
      const speech = id ? byId.get(id) : undefined;
      if (!speech || used.has(speech.messageId)) return [];
      used.add(speech.messageId);
      return [speech];
    });
    return speeches.length ? [{ key: speeches[0].messageId, speeches }] : [];
  });
  const remaining = run.speeches.filter(speech => !used.has(speech.messageId));
  return <details className="meeting-result">
    <summary>친구들의 회의 내용 <small>{run.speeches.length}개 발언</small></summary>
    <div className="result-transcript">
      {remaining.map(speech => <Bubble key={speech.messageId} speech={speech} />)}
      {conversations.map(conversation => <div className="result-conversation" key={conversation.key}>{conversation.speeches.map(speech => <Bubble key={speech.messageId} speech={speech} />)}</div>)}
    </div>
  </details>;
}
