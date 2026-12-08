import { useLayoutEffect, useRef, useState, type FormEvent } from 'react';
import type { Account, Expense, ExpenseEdit } from '../../api/onboarding';
import { AmountInput } from '../../components/ui/AmountInput';
import { validPayrollAccount } from './payrollDraft';
import { BottomSheet } from './BottomSheet';
import { LIVING_ITEMS, LIVING_OTHER, LIVING_CODES } from './onboardingView';
import { DAYS } from './SetupSheetFields';
import { Building2, Droplets, Ellipsis, Flame, House, Landmark, ShieldCheck, Smartphone, Wallet, Zap } from 'lucide-react';
import { ExpensePicker, ExpenseSelection, type ExpensePickerKind } from './ExpensePicker';
import './expense-picker.css';

const ITEM_ICONS = {
  월세: House, 관리비: Building2, 도시가스: Flame, 전기요금: Zap, 수도요금: Droplets,
  통신비: Smartphone, 보험료: ShieldCheck, '정기 생활비': Wallet,
} as const;

type ExpenseSheetProps = {
  publicDemo?: boolean;
  expense: Expense | null;
  accounts: Account[];
  defaultAccountRef: string;
  saving: boolean;
  error: string | null;
  onSave: (change: ExpenseEdit) => void;
  onClose: () => void;
};

/** 생활비 정기지출 추가·수정·빼기 (기획 F07, API-09). 실제 자동이체를 바꾸지 않는다. */
export function ExpenseSheet({ publicDemo = false, expense, accounts, defaultAccountRef, saving, error, onSave, onClose }: ExpenseSheetProps) {
  const purpose = expense?.purpose ?? 'LIVING';
  const method = expense ? expense.paymentMethod : 'BANK';
  const paymentMethod = method === 'BANK' || method === 'CARD' ? method : null;
  // 기관 원천 수정안 및 기존 금융 목적 일정은 백엔드에서 활성 수정 불가.
  const editable = !expense || ((purpose === 'LIVING' || purpose === 'OTHER') && expense.sourceType !== 'CUSTOMER_OVERRIDE');
  const otherPurpose = purpose === 'OTHER';
  const known = LIVING_ITEMS.find(name => LIVING_CODES[name] === expense?.itemType);
  const initialItem = expense ? (otherPurpose
    ? (expense.itemType === 'OTHER' ? LIVING_OTHER : '')
    : (known ?? (expense.itemType === 'LIVING_OTHER' ? LIVING_OTHER : ''))) : '';
  const [item, setItem] = useState(initialItem);
  const [openPicker, setOpenPicker] = useState<ExpensePickerKind | null>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const selectionRef = useRef<HTMLDivElement>(null);
  const returnTo = useRef<{ kind: ExpensePickerKind; scrollTop: number } | null>(null);
  const [guideOpen, setGuideOpen] = useState(false);
  const [otherName, setOtherName] = useState(expense && !known ? expense.itemName : '');
  const [amount, setAmount] = useState(expense?.amountKrw != null ? String(expense.amountKrw) : '');
  const [dueDay, setDueDay] = useState(expense ? String(expense.dueDay) : '');
  const [accountRef, setAccountRef] = useState(expense ? expense.paymentAccountRef ?? '' : defaultAccountRef);
  const [recipient, setRecipient] = useState(expense?.counterpartyLabel ?? '');
  const isOther = item === LIVING_OTHER;
  const label = isOther ? otherName.trim() : expense && known === item ? expense.itemName : item;
  const validAmount = (value: number) => Number.isSafeInteger(value) && value >= 0;
  const validDay = (value: number) => Number.isInteger(value) && value >= 1 && value <= 31;
  const canRemove = Boolean(expense && expense.amountKrw != null && validAmount(expense.amountKrw) && validDay(expense.dueDay) && expense.paymentAccountRef && paymentMethod);
  const demoAmountValid = !publicDemo || (Number(amount) >= 10000 && Number(amount) <= 1600000 && Number(amount) % 10000 === 0);
  const demoDayValid = !publicDemo || (Number(dueDay) >= 11 || (Number(dueDay) >= 1 && Number(dueDay) <= 7));
  const valid = editable && paymentMethod !== null && item !== '' && label.length > 0 && demoAmountValid && demoDayValid
    && amount.trim() !== '' && validAmount(Number(amount)) && validDay(Number(dueDay)) && validPayrollAccount(accountRef, accounts);

  function openSelection(kind: ExpensePickerKind, trigger: HTMLButtonElement) {
    returnTo.current = { kind, scrollTop: trigger.closest<HTMLElement>('.ob-sheet')?.scrollTop ?? 0 };
    setOpenPicker(kind);
  }

  function closeSelection() {
    setOpenPicker(null);
  }

  useLayoutEffect(() => {
    if (openPicker) {
      const pane = selectionRef.current;
      const sheet = pane?.closest<HTMLElement>('.ob-sheet');
      if (sheet) sheet.scrollTop = 0;
      pane?.focus({ preventScroll: true });
    } else if (returnTo.current) {
      const { kind, scrollTop } = returnTo.current;
      returnTo.current = null;
      const trigger = formRef.current?.querySelector<HTMLButtonElement>(`[data-expense-picker="${kind}"]`);
      trigger?.focus({ preventScroll: true });
      const sheet = formRef.current?.closest<HTMLElement>('.ob-sheet');
      if (sheet) sheet.scrollTop = scrollTop;
    }
  }, [openPicker]);

  function remove() {
    // 비활성화는 현재 입력 중인 값이 아니라 서버 원본 전체를 그대로 보낸다.
    if (!expense || !canRemove || expense.amountKrw == null || !expense.paymentAccountRef || !paymentMethod || saving) return;
    onSave({
      scheduleId: expense.scheduleId,
      itemType: expense.itemType,
      itemName: expense.itemName,
      counterpartyLabel: expense.counterpartyLabel,
      amountKrw: expense.amountKrw,
      dueDay: expense.dueDay,
      paymentMethod,
      paymentAccountRef: expense.paymentAccountRef,
      purpose: expense.purpose,
      active: false,
    });
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!valid || saving || !paymentMethod) return;
    onSave({
      ...(expense ? { scheduleId: expense.scheduleId } : {}),
      itemType: otherPurpose ? 'OTHER' : LIVING_CODES[item] ?? 'LIVING_OTHER',
      itemName: label,
      counterpartyLabel: recipient.trim() || null,
      amountKrw: Number(amount),
      dueDay: Number(dueDay),
      paymentMethod,
      paymentAccountRef: accountRef,
      purpose,
      active: true,
    });
  }

  if (expense && !editable) {
    return (
      <BottomSheet onClose={onClose} title="정기지출 확인">
        <p className="ob-form-note">{expense.itemName} · 금융 일정은 여기서 수정할 수 없어요.</p>
        {error && <p className="ob-sheet-error" role="alert">{error}</p>}
        <button className="ob-danger" disabled={saving || !canRemove} onClick={remove} type="button">목록에서 빼기</button>
        {!canRemove && <p className="ob-form-note">기존 결제 정보가 확인되지 않아 제외할 수 없어요. 금융정보 연결 상태를 확인해 주세요.</p>}
      </BottomSheet>
    );
  }

  const categories = (otherPurpose ? [LIVING_OTHER] : [...LIVING_ITEMS, LIVING_OTHER]).map(value => {
    const Icon = ITEM_ICONS[value as keyof typeof ITEM_ICONS] ?? Ellipsis;
    return {value, label: otherPurpose ? '기타 정기지출' : value, icon: <Icon size={21}/>};
  });
  const dates = DAYS.filter(day => !publicDemo || day <= 7 || day >= 11).map(day => ({value: String(day), label: day + '일'}));
  const accountOptions = accounts.map(account => ({value: account.accountRef, label: account.label, description: account.maskedNumber ?? undefined, icon: <Landmark size={21}/>}));
  const selection = openPicker === 'category' ? {
    title: '정기지출 항목 선택', label: '정기지출 항목', options: categories, value: item,
    description: '어떤 지출인지 선택해 주세요.', apply: setItem,
  } : openPicker === 'date' ? {
    title: '출금일 선택', label: '매월 출금일', options: dates, value: dueDay,
    description: publicDemo ? '매월 11~31일 또는 1~7일 중 선택해 주세요.' : '매월 돈이 나가는 날짜를 선택해 주세요.', apply: setDueDay,
  } : openPicker === 'account' ? {
    title: '출금 계좌 선택', label: '출금 계좌', options: accountOptions, value: accountRef,
    description: '정기지출에 사용할 계좌를 선택해 주세요.', apply: setAccountRef,
  } : null;

  return (
    <BottomSheet className={selection ? 'ob-expense-sheet ob-expense-sheet--choosing' : 'ob-expense-sheet'} onClose={selection ? closeSelection : onClose} title={selection?.title ?? (expense ? '정기지출 수정' : '정기지출 추가')}>
      {selection && openPicker ? (
        <div className="ob-expense-selection-pane" ref={selectionRef} tabIndex={-1}>
          <ExpenseSelection key={openPicker} label={selection.label} layout={openPicker} options={selection.options} value={selection.value} description={selection.description} disabled={saving} onCancel={closeSelection} onConfirm={value => { selection.apply(value); closeSelection(); }} />
        </div>
      ) : (
      <form className="ob-form ob-expense-form" onSubmit={submit} ref={formRef}>
        {publicDemo && <details className="ob-expense-guide" open={guideOpen} onToggle={event => setGuideOpen(event.currentTarget.open)}><summary>학생용 체험 안내</summary><p>가상 정보만 입력해 주세요. 1만 원 단위, 생활비 정기지출 합계 160만 원까지, 출금일 11~31일 또는 1~7일, 준비된 급여통장만 지원해요.</p></details>}
        <ExpensePicker label="정기지출 항목" placeholder="항목 선택" layout="category" options={categories} value={item} disabled={saving} onOpen={trigger => openSelection('category', trigger)} />
        <label className="ob-field">받는 분·거래처 (선택)<input maxLength={100} placeholder="예: 김민서" value={recipient} onChange={(event) => setRecipient(event.target.value)} /></label>
        {isOther && <label className="ob-field">기타 항목 이름<input maxLength={100} onChange={(event) => setOtherName(event.target.value)} placeholder="예: 학원비" value={otherName} /></label>}
        <AmountInput label="금액" onChange={setAmount} placeholder="예: 150000" thousands value={amount} />
        {publicDemo && <p className="ob-expense-hint">1만 원 단위 · 정기지출 합계 160만 원까지</p>}
        <ExpensePicker label="매월 출금일" placeholder="출금일 선택" layout="date" options={dates} value={dueDay} disabled={saving} onOpen={trigger => openSelection('date', trigger)} />
        {publicDemo && <p className="ob-expense-hint">11~31일 또는 1~7일 선택 가능</p>}
        <ExpensePicker label="출금 계좌" placeholder="계좌 선택" layout="account" options={accountOptions} value={accountRef} disabled={saving} onOpen={trigger => openSelection('account', trigger)} />
        <p className="ob-form-note">실제 자동이체는 바뀌지 않아요. 날짜가 없는 달은 말일로 계산해요.</p>
        {publicDemo && amount !== '' && !demoAmountValid && <p className="ob-sheet-error" role="status">1만 원 이상 160만 원 이하의 1만 원 단위 금액을 입력해 주세요.</p>}
        {error && <p className="ob-sheet-error" role="alert">{error}</p>}
        <button className="button button--primary pd-primary" disabled={!valid || saving} type="submit">{saving ? '저장하는 중…' : '저장하기'}</button>
        {expense && <button className="ob-danger" disabled={saving || !canRemove} onClick={remove} type="button">목록에서 빼기</button>}
        {expense && !canRemove && <p className="ob-form-note">{expense.amountKrw == null ? '금액을 확인 중인 항목이라 지금은 뺄 수 없어요. 금액을 입력해 저장한 뒤 빼 주세요.' : !expense.paymentAccountRef && paymentMethod ? '출금 계좌를 선택해 저장한 뒤 목록에서 빼 주세요.' : '기존 결제수단이 확인되지 않아 제외할 수 없어요. 금융정보 연결 상태를 확인해 주세요.'}</p>}
      </form>
      )}
    </BottomSheet>
  );
}
