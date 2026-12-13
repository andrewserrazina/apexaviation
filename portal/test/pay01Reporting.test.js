// PAY01-G -- reporting aggregation tests.
import { describe, it, expect } from 'vitest'
import {
  summarizeRevenue, summarizeOutstandingInvoices,
  summarizeInstructorCompensation, summarizeInstructorUtilization, formatCents,
  summarizeEarnedRevenue, summarizeBilledRevenue, summarizeTaxLiability,
  summarizeLeaseExpense, summarizeFounderHours, normalizedLaborCostCents,
  contributionMarginCents,
} from '../src/lib/pay01Reporting.js'

describe('summarizeRevenue', () => {
  it('sums only succeeded payments toward revenue, reporting failed separately', () => {
    const summary = summarizeRevenue([
      { amountCents: 39850, stripeFeeCents: 1200, netCents: 38650, status: 'succeeded' },
      { amountCents: 6500, stripeFeeCents: 220, netCents: 6280, status: 'succeeded' },
      { amountCents: 10000, status: 'failed' },
    ])
    expect(summary.succeededCount).toBe(2)
    expect(summary.failedCount).toBe(1)
    expect(summary.grossCents).toBe(46350)
    expect(summary.feeCents).toBe(1420)
    expect(summary.netCents).toBe(44930)
  })

  it('falls back to amountCents as net when no fee data is available yet', () => {
    const summary = summarizeRevenue([{ amountCents: 5000, status: 'succeeded' }])
    expect(summary.netCents).toBe(5000)
    expect(summary.feeCents).toBe(0)
  })

  it('returns all zeros for an empty list, not an error', () => {
    const summary = summarizeRevenue([])
    expect(summary).toEqual({ succeededCount: 0, failedCount: 0, grossCents: 0, feeCents: 0, netCents: 0 })
  })
})

describe('summarizeOutstandingInvoices', () => {
  it('only counts a finalized, unpaid invoice as outstanding', () => {
    const summary = summarizeOutstandingInvoices([
      { amountCents: 39850, invoiceStatus: 'finalized', status: 'unpaid' },
      { amountCents: 5000, invoiceStatus: 'finalized', status: 'paid' }, // already paid -- not outstanding
      { amountCents: 1000, invoiceStatus: 'draft', status: 'unpaid' }, // not yet reviewed -- not collectible
      { amountCents: 2000, invoiceStatus: 'void', status: 'unpaid' }, // withdrawn
      { amountCents: 500, invoiceStatus: null, status: 'unpaid' }, // legacy invoice, no lifecycle -- not counted here
    ])
    expect(summary.count).toBe(1)
    expect(summary.amountCents).toBe(39850)
  })
})

describe('summarizeInstructorCompensation', () => {
  it('splits accrued vs paid per instructor', () => {
    const summary = summarizeInstructorCompensation([
      { instructorId: 'cfi-1', amountCents: 7000, billableTenths: 20, status: 'accrued' },
      { instructorId: 'cfi-1', amountCents: 3500, billableTenths: 10, status: 'paid' },
      { instructorId: 'cfi-2', amountCents: 6500, billableTenths: 10, status: 'accrued' },
    ])
    const cfi1 = summary.find((r) => r.instructorId === 'cfi-1')
    const cfi2 = summary.find((r) => r.instructorId === 'cfi-2')
    expect(cfi1).toEqual({ instructorId: 'cfi-1', accruedCents: 7000, paidCents: 3500, accruedTenths: 20, paidTenths: 10 })
    expect(cfi2).toEqual({ instructorId: 'cfi-2', accruedCents: 6500, paidCents: 0, accruedTenths: 10, paidTenths: 0 })
  })

  it('a founder\'s $0.00 entries still show up, with real hours', () => {
    const summary = summarizeInstructorCompensation([
      { instructorId: 'founder', amountCents: 0, billableTenths: 20, status: 'accrued', isZeroCompensation: true },
    ])
    expect(summary[0].accruedCents).toBe(0)
    expect(summary[0].accruedTenths).toBe(20)
  })
})

describe('summarizeInstructorUtilization', () => {
  it('sums hours per instructor regardless of compensation amount', () => {
    const summary = summarizeInstructorUtilization([
      { instructorId: 'founder', billableTenths: 20 },
      { instructorId: 'founder', billableTenths: 15 },
      { instructorId: 'cfi-1', billableTenths: 10 },
    ])
    const founder = summary.find((r) => r.instructorId === 'founder')
    expect(founder.hours).toBe(3.5)
  })
})

describe('summarizeEarnedRevenue', () => {
  it('counts both draft and finalized invoices, but not void', () => {
    const summary = summarizeEarnedRevenue([
      { amountCents: 10000, invoiceStatus: 'draft' },
      { amountCents: 20000, invoiceStatus: 'finalized' },
      { amountCents: 5000, invoiceStatus: 'void' },
    ])
    expect(summary.count).toBe(2)
    expect(summary.amountCents).toBe(30000)
  })
})

describe('summarizeBilledRevenue', () => {
  it('counts only finalized invoices, excluding still-draft work', () => {
    const summary = summarizeBilledRevenue([
      { amountCents: 10000, invoiceStatus: 'draft' },
      { amountCents: 20000, invoiceStatus: 'finalized' },
    ])
    expect(summary.count).toBe(1)
    expect(summary.amountCents).toBe(20000)
  })
})

describe('summarizeTaxLiability', () => {
  it('sums only tax-kind line items, ignoring rental/instruction lines', () => {
    const summary = summarizeTaxLiability([
      { kind: 'aircraft_rental', amountCents: 15000 },
      { kind: 'tax', amountCents: 1238 },
      { kind: 'tax', amountCents: 495 },
    ])
    expect(summary.count).toBe(2)
    expect(summary.amountCents).toBe(1733)
  })
})

describe('summarizeLeaseExpense', () => {
  it('computes lease cost on the lessor billing basis, not the customer basis', () => {
    const aircraftById = new Map([
      ['n12345', { leaseRateCentsPerHour: 8000, lessorBillingBasis: 'tach' }],
    ])
    const dispatches = [
      { aircraftId: 'n12345', startingHobbs: 100, endingHobbs: 102, startingTach: 100, endingTach: 101.5 },
    ]
    expect(summarizeLeaseExpense(dispatches, aircraftById)).toBe(12000) // 1.5 tach hrs * $80/hr
  })

  it('contributes zero for a school-owned aircraft with no lease rate configured', () => {
    const aircraftById = new Map([['n67890', { leaseRateCentsPerHour: null, lessorBillingBasis: 'hobbs' }]])
    const dispatches = [{ aircraftId: 'n67890', startingHobbs: 50, endingHobbs: 52 }]
    expect(summarizeLeaseExpense(dispatches, aircraftById)).toBe(0)
  })
})

describe('summarizeFounderHours', () => {
  it('sums only zero-compensation entries, separate from total utilization', () => {
    const hours = summarizeFounderHours([
      { instructorId: 'founder', billableTenths: 20, isZeroCompensation: true },
      { instructorId: 'cfi-1', billableTenths: 10, isZeroCompensation: false },
    ])
    expect(hours).toBe(2)
  })
})

describe('normalizedLaborCostCents', () => {
  it('imputes founder hours at the average paid rate in the same period', () => {
    const cost = normalizedLaborCostCents([
      { amountCents: 6000, billableTenths: 20, isZeroCompensation: false }, // $30/hr paid
      { amountCents: 0, billableTenths: 10, isZeroCompensation: true }, // 1 founder hour
    ])
    // actual cost 6000 + imputed founder (10 tenths * 300 cents/tenth) = 6000 + 3000
    expect(cost).toBe(9000)
  })

  it('returns actual cost unchanged when there are no founder hours to impute', () => {
    const cost = normalizedLaborCostCents([
      { amountCents: 6000, billableTenths: 20, isZeroCompensation: false },
    ])
    expect(cost).toBe(6000)
  })

  it('returns null when founder hours exist but no paid rate exists to impute them at', () => {
    const cost = normalizedLaborCostCents([
      { amountCents: 0, billableTenths: 10, isZeroCompensation: true },
    ])
    expect(cost).toBeNull()
  })
})

describe('contributionMarginCents', () => {
  it('subtracts normalized labor cost and lease expense from billed revenue', () => {
    expect(contributionMarginCents(50000, 20000, 5000)).toBe(25000)
  })

  it('returns null when normalized labor cost is null, rather than a misleading number', () => {
    expect(contributionMarginCents(50000, null, 5000)).toBeNull()
  })
})

describe('formatCents', () => {
  it('formats a whole-dollar amount with the thousands separator', () => {
    expect(formatCents(123450)).toBe('$1,234.50')
  })

  it('formats a negative amount with a leading minus, not a double sign', () => {
    expect(formatCents(-2000)).toBe('-$20.00')
  })

  it('formats zero plainly', () => {
    expect(formatCents(0)).toBe('$0.00')
  })
})
