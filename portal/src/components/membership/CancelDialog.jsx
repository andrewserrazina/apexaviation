import Modal from '../Modal'
import { Button } from '../ui'
import { formatDate } from '../../lib/membership/model'

export default function CancelDialog({ periodEnd, busy, error, onConfirm, onClose }) {
  const end = formatDate(periodEnd)
  return (
    <Modal title="Cancel membership?" onClose={onClose}>
      <p>{end ? `You keep member access until ${end}, then it ends. You will not be charged again.` : 'Member access ends at the end of your paid period. You will not be charged again.'}</p>
      <p>Anything you bought separately is not affected.</p>
      {error && <p role="alert" className="membership-error">{error}</p>}
      <div className="membership-dialog__actions">
        <Button onClick={onClose} disabled={busy}>Keep membership</Button>
        <Button variant="danger" onClick={onConfirm} disabled={busy}>Cancel at period end</Button>
      </div>
    </Modal>
  )
}
