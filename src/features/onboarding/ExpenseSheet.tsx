import { useLayoutEffect, useRef, useState, type FormEvent } from 'react';
import type { Account, Expense, ExpenseEdit } from '../../api/onboarding';
import { AmountInput } from '../../components/ui/AmountInput';
import { validPayrollAccount } from './payrollDraft';
import { BottomSheet } from './BottomSheet';
import { LIVING_ITEMS, LIVING_OTHER, LIVING_CODES } from './onboardingView';
import { Building2, Droplets, Ellipsis, Flame, House, Landmark, ShieldCheck, Smartphone, Wallet, Zap } from 'lucide-react';
import { ExpenseCategoryCards, ExpensePicker, ExpenseSelection, type ExpensePickerKind } from './ExpensePicker';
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
    return {value, label: otherPurpose ? '기타 정기지출' : value, icon: <Icon size={20}/>};
  });
  const accountOptions = accounts.map(account => ({value: account.accountRef, label: account.label, description: account.maskedNumber ?? undefined, icon: <Landmark size={18}/>}));
  const selection = openPicker === 'account' ? {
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
        <ExpenseCategoryCards options={categories} value={item} disabled={saving} onChange={setItem} />
        {isOther && <label className="ob-field">기타 항목 이름<input disabled={saving} maxLength={100} onChange={(event) => setOtherName(event.target.value)} placeholder="예: 학원비" value={otherName} /></label>}
        <div className="ob-expense-amount">
          <AmountInput label="매월 나가는 금액" onChange={setAmount} placeholder="0" thousands value={amount} disabled={saving} />
          {publicDemo && <p className="ob-expense-hint">1만 원 단위 · 합계 160만 원 이하</p>}
        </div>
        <div className="ob-expense-payment">
          <label className="ob-expense-day">
            <span className="ob-expense-label">출금일</span>
            <span className="ob-expense-day-value"><span aria-hidden="true">매월</span><input aria-label="출금일" aria-invalid={dueDay !== '' && (!validDay(Number(dueDay)) || !demoDayValid)} aria-describedby={dueDay !== '' && (!validDay(Number(dueDay)) || !demoDayValid) ? 'expense-day-error' : undefined} type="text" inputMode="numeric" pattern="[0-9]*" maxLength={2} placeholder="00" value={dueDay} disabled={saving} onChange={event => { if (/^\d{0,2}$/.test(event.target.value)) setDueDay(event.target.value); }} /><span aria-hidden="true">일</span></span>
          </label>
          {dueDay !== '' && (!validDay(Number(dueDay)) || !demoDayValid) && <p className="ob-expense-day-error" id="expense-day-error" role="status">{!validDay(Number(dueDay)) ? '1~31일을 입력해 주세요.' : '체험 가능 날짜: 1~7일, 11~31일'}</p>}
          {!publicDemo && validDay(Number(dueDay)) && Number(dueDay) >= 29 && <p className="ob-expense-day-note">해당 날짜가 없는 달은 말일로 적용돼요.</p>}
          <ExpensePicker label="출금 계좌" placeholder="선택" layout="account" options={accountOptions} value={accountRef} disabled={saving} onOpen={trigger => openSelection('account', trigger)} />
          <label className="ob-expense-recipient"><span>받는 곳</span><input disabled={saving} maxLength={100} placeholder="선택 입력" value={recipient} onChange={(event) => setRecipient(event.target.value)} /></label>
        </div>
        <p className="ob-expense-disclosure">{publicDemo ? '가상 정보로 체험해 주세요.' : '실제 자동이체는 변경되지 않아요.'}</p>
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
