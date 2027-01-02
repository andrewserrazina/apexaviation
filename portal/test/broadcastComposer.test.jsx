import { describe, it, expect, afterEach, vi } from 'vitest'
import { render, screen, fireEvent, cleanup } from '@testing-library/react'
import { useState } from 'react'
import BroadcastComposer from '../src/components/BroadcastComposer.jsx'
import { renderBroadcastEmail } from '../supabase/functions/_shared/broadcastEmail.ts'

const config = { from: 'Apex <noreply@example.com>', replyTo: '', mailingAddress: '', missing: ['MARKETING_MAILING_ADDRESS'], ready: false }

function Harness() {
  const [subject, setSubject] = useState('')
  const [message, setMessage] = useState('')
  const [isHtml, setIsHtml] = useState(false)
  return <BroadcastComposer {...{ subject, setSubject, message, setMessage, isHtml, setIsHtml, config }} testEmail="admin@example.com" onSendTest={vi.fn()} />
}
const frame = () => screen.getByTitle('Email preview')

afterEach(cleanup)

describe('BroadcastComposer', () => {
  it('previews the complete email from the shared renderer in a scriptless sandbox', () => {
    render(<Harness />)
    fireEvent.change(screen.getByLabelText('Subject'), { target: { value: 'News' } })
    fireEvent.change(screen.getByLabelText('Message'), { target: { value: 'Hello' } })
    expect(frame().getAttribute('srcdoc')).toBe(renderBroadcastEmail({ subject: 'News', message: 'Hello', mailingAddress: '' }).html)
    expect(frame().getAttribute('sandbox')).toBe('')
    fireEvent.change(screen.getByLabelText('Subject'), { target: { value: 'Update' } })
    expect(frame().getAttribute('srcdoc')).toContain('>Update</h1>')
  })

  it('switches width and format, and states what is missing and where replies go', () => {
    render(<Harness />)
    fireEvent.click(screen.getByRole('button', { name: 'Mobile' }))
    expect(frame().style.width).toBe('375px')
    fireEvent.click(screen.getByRole('button', { name: 'Desktop' }))
    expect(frame().style.width).toBe('600px')
    fireEvent.click(screen.getByRole('button', { name: 'HTML' }))
    expect(screen.getByLabelText('Message (HTML fragment)')).toBeTruthy()
    expect(screen.getByText(/Sending is off until these are set: MARKETING_MAILING_ADDRESS/)).toBeTruthy()
    expect(screen.getByText(/replies go to the sender address/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Full preview' }))
    expect(screen.getByRole('dialog')).toBeTruthy()
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(screen.queryByRole('dialog')).toBeNull()
  })
})
