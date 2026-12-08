import { render, screen, fireEvent } from '@testing-library/react';
import { expect, it } from 'vitest';
import type { PlanLine } from '../../api/dashboard';
import type { Candidate } from '../../api/analysis';
import { PlanComparison, PlanDistribution, PlanChanges } from './PlanComparison';
const candidate = (role: string): Candidate => ({ candidateId: role, role, selectable: true, lines: [], advantages: [], drawbacks: [], issues: [] });
it('비교 영역에서 상세 확인 대상을 전환하고 다른 안의 상세를 반복 표시하지 않는다', () => {
  render(<PlanComparison candidates={['PUDDING','WIBEE','DOOJI'].map(candidate)} renderDetail={c => <p>{c.role} 상세</p>} />);
  expect(screen.getByText('PUDDING 상세')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: '두지 성장' }));
  expect(screen.getByText('DOOJI 상세')).toBeInTheDocument();
  expect(screen.queryByText('PUDDING 상세')).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: '두지 성장' })).toHaveAttribute('aria-pressed','true');
});

it('배분 그래프는 기존 공통 막대의 금액과 비율을 제공한다', () => {
  render(<PlanDistribution principal={200000} lines={[{category:'LIVING',amountKrw:200000} as import('../../api/dashboard').PlanLine]} />);
  const segment = screen.getByRole('button', {name:/생활비.*200,000원.*100.0%/});
  fireEvent.click(segment);
  expect(screen.getByRole('tooltip')).toHaveTextContent('생활비 · 200,000원 · 100.0%');
  expect(screen.getByText('배분 원금').closest('.plan-principal')).not.toContainElement(screen.getByRole('tooltip'));
  fireEvent.keyDown(segment,{key:'Escape'});
  expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();
});

it('세 금액과 누락 항목을 같은 비교 그룹에서 원 단위로 확인한다', () => {
  const lines = (amountKrw: number) => [{category:'LIVING',amountKrw} as PlanLine];
  render(<PlanComparison candidates={[{...candidate('PUDDING'),lines:lines(1234567)},{...candidate('WIBEE'),lines:lines(0)},candidate('DOOJI')]} renderDetail={() => null} />);
  expect(screen.getByRole('group',{name:'생활비 · 푸딩 · 1,234,567원'})).toHaveTextContent('1,234,567');
  expect(screen.getByRole('group',{name:'생활비 · 위비 · 0원'})).toHaveTextContent('0');
  expect(screen.getByRole('group',{name:'생활비 · 두지 · 해당 항목 없음'})).toHaveTextContent('—');
});

it('확인 필요는 0원이나 누락 항목과 구별한다', () => {
  const lines = (amountKrw: number) => [{category:'LIVING',amountKrw} as PlanLine];
  render(<PlanComparison candidates={[{...candidate('PUDDING'),lines:lines(0)},candidate('WIBEE'),{...candidate('DOOJI'),lines:lines(Number.NaN)}]} renderDetail={() => null} />);
  expect(screen.getByRole('group',{name:'생활비 · 푸딩 · 0원'})).toHaveTextContent(/^0$/);
  expect(screen.getByRole('group',{name:'생활비 · 위비 · 해당 항목 없음'})).toHaveTextContent(/^—$/);
  expect(screen.getByRole('group',{name:/생활비 · 두지 · 확인 필요/})).toHaveTextContent(/^확인 필요$/);
});

it('수정 전후 금액과 실행일을 같은 항목에서 구분하고 삭제된 항목을 0원으로 바꾸지 않는다', () => {
  const before = {lineId:'a',category:'LIVING',amountKrw:200000,executionDate:null} as PlanLine;
  const removed = {lineId:'b',category:'SAVING',amountKrw:10000,executionDate:'2026-12-09'} as PlanLine;
  render(<PlanChanges original={[before,removed]} edited={[{...before,amountKrw:210000,executionDate:'2026-12-10'}]} />);
  expect(screen.getByText('200,000원')).toBeInTheDocument();
  expect(screen.getByText('210,000원')).toBeInTheDocument();
  expect(screen.getByText('2026-12-10')).toBeInTheDocument();
  expect(screen.getAllByText('항목 없음')).toHaveLength(2);
});

it('같은 금액도 기본 노출하고 차이가 있는 금액만 강조한다', () => {
  const roles = ['PUDDING', 'WIBEE', 'DOOJI'];
  render(<PlanComparison candidates={roles.map((role, index) => ({ ...candidate(role), lines: [{category:'LIVING',amountKrw:200000}, {category:'SAVING',amountKrw:index * 10000}] as PlanLine[] }))} renderDetail={() => null} />);
  expect(screen.getByRole('group',{name:'생활비'})).toHaveClass('is-common');
  expect(screen.getByRole('group',{name:'저축'})).toHaveClass('is-distinct');
  expect(screen.getByRole('group',{name:'생활비 · 위비 · 200,000원'})).toBeVisible();
});

it('선택 불가 배분안도 상세 조회가 가능하다', () => {
  render(<PlanComparison candidates={[candidate('PUDDING'), {...candidate('WIBEE'), selectable:false}]} renderDetail={c => <button disabled={!c.selectable}>이 배분안 선택</button>} />);
  const detail = screen.getByRole('button', {name:/위비 효율 상세만 조회 가능/});
  expect(detail).toBeEnabled();
  fireEvent.click(detail);
  expect(screen.getByRole('status')).toHaveTextContent('최종 선택할 수 없어요');
  expect(screen.getByRole('button',{name:'이 배분안 선택'})).toBeDisabled();
});

it('공통 원금은 한 번만 강조하고 그래프와 정확한 금액 접근을 유지한다', () => {
  const lines = [{category:'LIVING',amountKrw:200000} as PlanLine];
  render(<PlanComparison candidates={['PUDDING','WIBEE','DOOJI'].map(role => ({...candidate(role),totalNewAllocationKrw:200000,lines}))} renderDetail={(c, commonPrincipal) => <PlanDistribution lines={c.lines} principal={c.totalNewAllocationKrw} compact={commonPrincipal} />} />);
  expect(screen.getByText('이번 배분 금액')).toBeVisible();
  expect(screen.queryByText('배분 원금')).not.toBeInTheDocument();
  const segment = screen.getByRole('button',{name:/생활비.*200,000원.*100.0%/});
  fireEvent.click(segment);
  expect(screen.getByRole('tooltip')).toHaveTextContent('200,000원');
});
it('배분안마다 원금이 다르면 선택한 원금을 별도로 표시한다', () => {
  render(<PlanComparison candidates={[{...candidate('PUDDING'),totalNewAllocationKrw:100},{...candidate('WIBEE'),totalNewAllocationKrw:200}]} renderDetail={(c, commonPrincipal) => <PlanDistribution lines={c.lines} principal={c.totalNewAllocationKrw} compact={commonPrincipal} />} />);
  expect(screen.queryByText('이번 배분 금액')).not.toBeInTheDocument();
  expect(screen.getByText('배분 원금')).toBeVisible();
  expect(screen.getByText('100원')).toBeVisible();
});
