/** 최초 설정 진행 표시 (기관 연결 화면과 같은 모양). */
export function OnboardingStep({ label, step }: { label: string; step: 1 | 2 | 3 }) {
  return (
    <div className="connect-step">
      <span className="connect-step-label">{label}</span>
      <div
        aria-label="최초 설정 진행률"
        aria-valuemax={3}
        aria-valuemin={1}
        aria-valuenow={step}
        aria-valuetext={`3단계 중 ${step}단계`}
        className="connect-progress"
        role="progressbar"
      >
        {[1, 2, 3].map((index) => <i className={index <= step ? 'is-on' : undefined} key={index} />)}
      </div>
    </div>
  );
}
