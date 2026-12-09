import { ArrowLeftRight, Banknote, CalendarDays, ChevronRight, CircleHelp, Coins, Landmark, PiggyBank, ShoppingBag, Wallet, type LucideIcon } from 'lucide-react';
import { useState } from 'react';
import type { ClassificationCategory, UnclearTransaction } from '../../api/onboarding';
import { formatWon } from '../../utils/format';
import { BottomSheet } from './BottomSheet';
import { CATEGORY_CHOICES } from './onboardingView';

const ICONS: Record<ClassificationCategory, LucideIcon> = {
  FIXED_LIVING: Wallet,
  FIXED_SAVING_INVESTMENT: PiggyBank,
  FIXED_DEBT: Landmark,
  VARIABLE_INCLUDED: ShoppingBag,
  VARIABLE_EXCLUDED: CalendarDays,
  TRANSFER_DUPLICATE: ArrowLeftRight,
  SALARY: Banknote,
  OTHER_INCOME: Coins,
  UNKNOWN: CircleHelp,
};

type Props = {
  transaction: UnclearTransaction;
  accountLabel?: string;
  saving: boolean;
  error: string | null;
  onChoose: (category: ClassificationCategory) => void;
  /** 건너뛰기도 UNKNOWN으로 확정하며 저장 성공 후에만 다음 질문으로 이동한다. */
  onSkip: () => void;
};

function formatDate(date: string) {
  const [year, month, day] = date.slice(0, 10).split('-');
  return `${year}.${month}.${day}`;
}

/** 용도가 모호한 거래 확인 (기획 F08, API-10). 캐릭터 없이 거래 정보와 고정 선택지만 보여준다. */
export function TransactionQuestionSheet({ transaction, accountLabel, saving, error, onChoose, onSkip }: Props) {
  const choices = new Set<ClassificationCategory>([...(transaction.candidateCategories ?? []), 'UNKNOWN']);
  const repeatDay = transaction.recurringDay;
  const account = accountLabel;
  // 월급 후보 입금은 선택지에 SALARY가 있다. 서버 응답에 방향 필드가 없어 선택지로 구분한다.
  const isIncome = choices.has('SALARY');
  const suggested = transaction.suggested && choices.has(transaction.suggested) ? transaction.suggested : null;
  const [selected, setSelected] = useState<ClassificationCategory | null>(suggested);

  return (
    <BottomSheet className="ob-question" closable={false} lead="잠깐, 확인하고 싶은 게 있어요!" onClose={() => { /* 명시적으로 선택하기 전에는 질문을 유지한다. */ }} title={isIncome ? '이 입금이 월급 맞나요?' : '이 돈은 어디에 쓰셨나요?'}>
      <section className="ob-record" aria-label="확인할 거래">
        <strong>{isIncome ? '입금' : '출금'} {formatWon(transaction.amountKrw)}</strong>
        <dl>
          {account && <div><dt>{isIncome ? '입금 통장' : '출금 통장'}</dt><dd>{account}</dd></div>}
          <div><dt>{isIncome ? '보낸 분' : '받는 분'}</dt><dd>{transaction.label}</dd></div>
          <div><dt>거래일</dt><dd>{repeatDay ? `매월 ${repeatDay}일 · 반복` : formatDate(transaction.date)}</dd></div>
        </dl>
      </section>
      {suggested && <p className="ob-note">자동으로 분류했어요. 맞는지 확인해 주세요.</p>}
      {error && <p className="ob-sheet-error" role="alert">{error}</p>}
      <div className="ob-choices">
        {[...choices].map((category) => {
          const Icon = ICONS[category];
          return (
            <button className="ob-choice" disabled={saving} key={category} onClick={() => (suggested ? setSelected(category) : onChoose(category))} type="button" {...(suggested ? { 'aria-pressed': selected === category } : {})}>
              <span className="ob-choice-icon" aria-hidden="true"><Icon size={20} /></span>
              <span className="ob-choice-label">{CATEGORY_CHOICES[category]}{category === 'UNKNOWN' && <small> (분석에서 제외)</small>}</span>
              <ChevronRight aria-hidden="true" className="ob-choice-chevron" size={18} />
            </button>
          );
        })}
      </div>
      {suggested && <button className="button button--primary full-width" disabled={saving || !selected} onClick={() => selected && onChoose(selected)} type="button">이대로 확인</button>}
      <button className="ob-skip" disabled={saving} onClick={onSkip} type="button">건너뛰기</button>
    </BottomSheet>
  );
}
