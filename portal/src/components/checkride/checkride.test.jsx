import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup } from '@testing-library/react'
import BinderSection from './BinderSection'
import ContentBody from './ContentBody'

afterEach(cleanup)

const body = { title: 'Applicant documents', part: 'Applicant', items: [{ id: 'medical', label: 'Medical certificate', tip: 'Check the date.' }] }
const entries = [
  { section_key: 'IRA-B-01', entry_key: 'medical', value: 'instrument note' },
  { section_key: 'CAS-B-01', entry_key: 'medical', value: 'commercial note' },
]

describe('BinderSection', () => {
  it('shows only the responses stored for its own section', () => {
    render(<BinderSection sectionKey="CAS-B-01" body={body} entries={entries} onSave={() => {}} />)
    expect(screen.getByLabelText('Medical certificate').value).toBe('commercial note')
  })

  it('saves against its own section, and only when changed', () => {
    const onSave = vi.fn()
    render(<BinderSection sectionKey="IRA-B-01" body={body} entries={entries} onSave={onSave} />)
    const input = screen.getByLabelText('Medical certificate')
    fireEvent.blur(input)
    expect(onSave).not.toHaveBeenCalled()
    fireEvent.change(input, { target: { value: 'renewed' } })
    fireEvent.blur(input)
    expect(onSave).toHaveBeenCalledWith('IRA-B-01', 'medical', 'renewed')
  })
})

describe('ContentBody', () => {
  it('renders authored text as text, never as markup', () => {
    const { container } = render(<ContentBody collection="questions" body={{ question: '<img src=x onerror=alert(1)>', model_answer: 'a', sources: [{ ref: 'AIM 6-4-1' }] }} />)
    expect(container.querySelector('img')).toBeNull()
    expect(screen.getByText('AIM 6-4-1')).toBeTruthy()
  })

  it('renders each collection type a reviewer can open', () => {
    const samples = {
      scenarios: { title: 't', situation: 's', decision_points: [{ prompt: 'p', strong_response: 'r', red_flags: ['f'] }], debrief: 'd' },
      oral_flows: { title: 't', opening: 'o', stages: [{ level: 1, prompt: 'p', expected: 'e', if_weak: 'w', if_strong: 's' }] },
      quick_reference: { title: 't', rows: [{ item: 'i', detail: 'd', source: 'AIM 5-3-8' }] },
      binder: body,
      readiness: { title: 't', ready_when: ['r'], not_ready_signs: ['n'] },
      study_recommendations: { title: 't', read: ['AIM 7-1-4'], practice: ['p'] },
    }
    for (const [collection, sample] of Object.entries(samples)) {
      const view = render(<ContentBody collection={collection} body={sample} />)
      expect(view.container.textContent.length, collection).toBeGreaterThan(1)
      view.unmount()
    }
  })
})
