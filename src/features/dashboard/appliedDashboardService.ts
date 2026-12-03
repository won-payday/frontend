import type {
  DashboardService,
  ExecutionReceipt,
  PlanLine,
  PlanStatus,
} from '../../api/dashboard';
import type { AppliedPlan } from '../execution/ExecutionFlow';
import { createMockDashboardService } from './mockDashboardService';

const categories: Record<string, [PlanLine['category'], PlanLine['purpose']]> =
  {
    living: ['LIVING', 'LIVING_RESERVE'],
    mandatory: ['REQUIRED_DEBT', 'REQUIRED_PAYMENT'],
    extra: ['EXTRA_DEBT', 'EXTRA_REPAYMENT'],
    saving: ['SAVING', 'SAVING_DEPOSIT'],
    invest: ['INVESTMENT', 'SECURITIES_DEPOSIT'],
  };

// The integrated preview passes the plan actually chosen in the meeting to the dashboard.
export function appliedDashboardService(
  applied: AppliedPlan,
): DashboardService {
  const service = createMockDashboardService({ scenario: 'planned' });
  const planId = 'P01-PLAN-20261125',
    salaryId = 'P01-SAL-20261125';
  const asOf = '2026-11-25T10:00:00+09:00';
  const pending = applied.items.filter(
    (item) => !applied.completed.includes(item.id),
  );
  const status: PlanStatus = !applied.approved
    ? 'READY_FOR_CONFIRMATION'
    : !pending.length
      ? 'COMPLETED'
      : applied.completed.length
        ? 'PARTIALLY_EXECUTED'
        : 'APPROVED';
  const selectedRole =
    { 푸딩: 'PUDDING', 위비: 'WIBEE', 두지: 'DOOJI' }[applied.name] ?? null;
  const executions: ExecutionReceipt[] = applied.items
    .filter((item) => applied.completed.includes(item.id))
    .map((item) => ({
      executionId: 'EXE-' + item.id,
      lineId: item.id,
      status: 'SUCCEEDED',
      requestedKrw: item.amount,
      executedKrw: item.amount,
      remainingKrw: 0,
      asOf,
      reason: null,
      investmentFollowupAvailable: false,
    }));
  const latest: PlanLine[] = applied.lines
    .filter((line) => line.amount > 0)
    .map((line) => {
      const [category, purpose] = categories[line.id];
      const item = applied.items.find((row) => row.id === line.id);
      return {
        lineId: line.id,
        category,
        purpose,
        targetLabel: line.account,
        amountKrw: line.amount,
        timing: item ? (item.available ? 'NOW' : 'WAIT') : 'KEEP',
        executionDate: line.date,
        executionTotalKrw: item?.amount ?? null,
        existingFundingKrw: null,
        targetAccountRef: null,
        targetRef: null,
        deadline: null,
        quoteRef: null,
        conditions: [],
        effects: [],
        certainty: 'CONFIRMED',
      };
    });
  return {
    ...service,
    async getDashboard(signal) {
      const home = await service.getDashboard(signal);
      return {
        ...home,
        pending: pending.map((item) => ({
          lineId: item.id,
          planId,
          label: item.name,
          dueDate: item.date,
          amountKrw: item.amount,
          remainingKrw: item.amount,
          status: 'PENDING',
        })),
      };
    },
    async getHistory() {
      return {
        items: [
          {
            planId,
            salaryId,
            selectedRole,
            status,
            principalKrw: applied.total,
            actualExecutedKrw: executions.reduce(
              (sum, row) => sum + (row.executedKrw ?? 0),
              0,
            ),
            salaryDate: '2026-11-25',
          },
        ],
        nextCursor: null,
      };
    },
    async getPlan() {
      return {
        plan: {
          planId,
          salaryId,
          principalKrw: applied.total,
          unallocatedKrw: 0,
          version: 1,
          status,
          approvalId: applied.approved ? 'APR-1' : null,
        },
        selectedRole,
        latest,
        executions,
        approvalQuotes: [],
      };
    },
  };
}
