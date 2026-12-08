import { useId, useRef } from 'react';
import { Info, RotateCcw } from 'lucide-react';
import { Link } from 'react-router-dom';
import './demo-mode.css';

/** 공개 체험만의 설정을 전체 메뉴 하단에 배치해 주요 화면은 공통 UI를 유지한다. */
export function DemoExperienceSettings({ onReset }: { onReset: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const dialogTitleId = useId();
  const descriptionId = useId();

  function reset() {
    if (!dialog.current?.open) return;
    dialog.current.close();
    onReset();
  }

  return (
    <section className="demo-experience" aria-labelledby={titleId}>
      <div className="demo-experience-info">
        <span className="demo-experience-icon"><Info size={20} aria-hidden="true" /></span>
        <div>
          <h2 id={titleId}>체험 안내</h2>
          <p>시연용 가상 금융정보와 미리 준비된 AI 응답을 사용해요. 실제 금융거래는 발생하지 않아요.</p>
        </div>
      </div>
      <button className="demo-experience-reset" type="button" aria-haspopup="dialog" onClick={() => dialog.current?.showModal()}>
        <RotateCcw size={16} aria-hidden="true" />체험 초기화
      </button>
      <dialog ref={dialog} className="demo-experience-dialog" aria-labelledby={dialogTitleId} aria-describedby={descriptionId}>
        <span className="demo-experience-icon demo-experience-dialog-icon"><RotateCcw size={24} aria-hidden="true" /></span>
        <h2 id={dialogTitleId}>처음부터 다시 체험할까요?</h2>
        <p id={descriptionId}>이 브라우저 탭에서 진행한 체험 내용만 초기화하고 처음 화면으로 돌아가요.</p>
        <div className="demo-experience-actions">
          <button className="button button--secondary" type="button" onClick={() => dialog.current?.close()}>취소</button>
          <button className="button button--primary" type="button" onClick={reset}>초기화하기</button>
        </div>
      </dialog>
    </section>
  );
}

export function DemoAnalysisPending() {
  return (
    <section className="demo-mode-panel">
      <h1>학생용 월급 분석 체험 준비 중</h1>
      <p>현재 가상 자산과 설정을 둘러볼 수 있어요. 세 친구의 최신 분석·모의 실행 예시는 준비 중이에요.</p>
      <Link className="button button--primary" to="/dashboard">대시보드로 돌아가기</Link>
    </section>
  );
}

export function JudgeEntryPending() {
  return (
    <main className="demo-mode-panel">
      <h1>심사위원 전용 접속</h1>
      <p>개별 초대 인증을 준비하고 있어요. 공개 체험으로 자동 전환하거나 계정을 자동으로 로그인하지 않아요.</p>
      <a className="button button--secondary" href="/login">일반 로그인</a>
    </main>
  );
}
