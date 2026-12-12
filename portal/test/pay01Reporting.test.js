// PAY01-G -- reporting aggregation tests.
import { describe, it, expect } from 'vitest'
import {
  summarizeRevenue, summarizeOutstandingInvoices,
  summarizeInstructorCompensation, summarizeInstructorUtilization, formatCents,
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
