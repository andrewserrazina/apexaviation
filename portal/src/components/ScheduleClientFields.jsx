import { CLIENT_MODES } from '../lib/independentClients'

const MODE_LABELS = {
  [CLIENT_MODES.STUDENT]: 'Existing student',
  [CLIENT_MODES.CLIENT]: 'Existing independent client',
  [CLIENT_MODES.NEW_CLIENT]: 'New independent client',
}

// Who the lesson is for. `onChange` receives a partial form patch.
export default function ScheduleClientFields({ form, students, clients, onModeChange, onChange }) {
  const newClient = form.new_client
  const setNewClient = (key, value) => onChange({ new_client: { ...newClient, [key]: value } })

  return (
    <>
      <div className="form-group">
        <label htmlFor="lesson-client-mode">Client Type</label>
        <select id="lesson-client-mode" value={form.client_mode} onChange={e => onModeChange(e.target.value)}>
          {Object.values(CLIENT_MODES).map(mode => <option key={mode} value={mode}>{MODE_LABELS[mode]}</option>)}
        </select>
      </div>

      {form.client_mode === CLIENT_MODES.STUDENT && (
        <div className="form-group">
          <label htmlFor="lesson-student">Student</label>
          <select id="lesson-student" value={form.student_id} onChange={e => onChange({ student_id: e.target.value })} required>
            <option value="">Select student</option>
            {students.map(s => <option key={s.id} value={s.id}>{s.full_name}</option>)}
          </select>
        </div>
      )}

      {form.client_mode === CLIENT_MODES.CLIENT && (
        <div className="form-group">
          <label htmlFor="lesson-client">Independent Client</label>
          <select id="lesson-client" value={form.independent_client_id} onChange={e => onChange({ independent_client_id: e.target.value })} required>
            <option value="">Select client</option>
            {clients.map(c => <option key={c.id} value={c.id}>{c.full_name}{c.email ? ` (${c.email})` : ''}</option>)}
          </select>
        </div>
      )}

      {form.client_mode === CLIENT_MODES.NEW_CLIENT && (
        <>
          <div className="form-group">
            <label htmlFor="new-client-name">Client Name</label>
            <input id="new-client-name" type="text" value={newClient.full_name} onChange={e => setNewClient('full_name', e.target.value)} required />
          </div>
          <div className="form-row">
            <div className="form-group">
              <label htmlFor="new-client-email">Email (optional)</label>
              <input id="new-client-email" type="email" value={newClient.email} onChange={e => setNewClient('email', e.target.value)} />
            </div>
            <div className="form-group">
              <label htmlFor="new-client-phone">Phone (optional)</label>
              <input id="new-client-phone" type="tel" value={newClient.phone} onChange={e => setNewClient('phone', e.target.value)} />
            </div>
          </div>
        </>
      )}
    </>
  )
}
