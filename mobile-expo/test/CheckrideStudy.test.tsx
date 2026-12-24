import { render, screen, fireEvent, act, waitFor } from '@testing-library/react-native'
import CheckrideStudyScreen from '../app/(app)/library/checkride/[certificate]'
import { CheckrideStudyCard } from '../components/CheckrideStudyCard'
import { acsTree } from '../lib/checkrideTree'

jest.mock('expo-router', () => ({
  router: { push: jest.fn() },
  useLocalSearchParams: () => ({ certificate: 'instrument_airplane' }),
}))
jest.mock('../hooks/useCheckridePrepPurchase', () => ({
  useCheckridePrepPurchase: () => ({ state: 'idle', product: null, errorMessage: null, purchase: jest.fn(), restore: jest.fn() }),
}))
jest.mock('../contexts/BootstrapContext', () => ({ useBootstrapContext: () => ({ data: { user: { id: 'u1' } } }) }))

const mockCatalog = jest.fn()
const mockContent = jest.fn()
const mockProgress = jest.fn()
const mockSave = jest.fn()
jest.mock('../lib/api/checkridePrep', () => ({
  fetchCheckrideCatalog: () => mockCatalog(),
  fetchCheckrideContent: (key: string) => mockContent(key),
  fetchCheckrideProgress: (user: string, key: string) => mockProgress(user, key),
  saveCheckrideRating: (...args: unknown[]) => mockSave(...args),
}))

const item = { collection: 'questions', key: 'IRA-Q-1', version: 1, body: { question: 'When are you current?', model_answer: 'The answer.', acs: ['IR.I.A.K1'] } }

beforeEach(() => {
  jest.clearAllMocks()
  mockContent.mockResolvedValue({
    certificateKey: 'instrument_airplane',
    preview: false,
    items: [item],
    acsOutline: [{ area: 'I', title: 'Preflight Preparation', tasks: [{ task: 'A', title: 'Pilot Qualifications' }] }],
  })
  mockProgress.mockResolvedValue([])
  mockSave.mockResolvedValue(undefined)
})

describe('CheckrideStudyCard', () => {
  it('renders nothing while no product is open to the account', async () => {
    mockCatalog.mockResolvedValue([])
    await render(<CheckrideStudyCard />)
    await act(async () => {})
    expect(screen.queryByText('Checkride Prep')).toBeNull()
  })

  it('renders nothing when the catalog call fails', async () => {
    mockCatalog.mockRejectedValue(new Error('offline'))
    await render(<CheckrideStudyCard />)
    await act(async () => {})
    expect(screen.queryByText('Checkride Prep')).toBeNull()
  })
})

describe('CheckrideStudyScreen', () => {
  it('navigates by area and task, reveals an answer and saves a rating for this certificate', async () => {
    await render(<CheckrideStudyScreen />)
    await waitFor(() => screen.getByText(/Area I\. Preflight Preparation/))
    expect(screen.queryByText('The answer.')).toBeNull()
    await fireEvent.press(screen.getByText(/Area I\./))
    await fireEvent.press(screen.getByText(/Task A\. Pilot Qualifications/))
    await fireEvent.press(screen.getByText(/When are you current/))
    expect(screen.getByText('The answer.')).toBeTruthy()
    await fireEvent.press(screen.getByText('Confident'))
    expect(mockSave).toHaveBeenCalledWith('u1', 'instrument_airplane', { item_key: 'IRA-Q-1', self_rating: 'confident', times_practiced: 1 })
  })

  it('shows an error, not content, when the server refuses', async () => {
    mockContent.mockRejectedValue(new Error('Not found'))
    await render(<CheckrideStudyScreen />)
    await waitFor(() => screen.getByText('We couldn’t load your study material.'))
  })
})

describe('acsTree', () => {
  it('orders areas as the ACS does', () => {
    const q = (key: string, code: string) => ({ ...item, key, body: { acs: [code] } })
    expect(acsTree([q('b', 'IR.V.A.K1'), q('a', 'IR.II.A.K1')]).map((a) => a.area)).toEqual(['II', 'V'])
  })
})
