import { describe, expect, it } from 'bun:test'
import { screen, waitFor, within } from '@testing-library/react'
import { ConfirmProvider } from '../../../src/components/ui/ConfirmDialog.jsx'
import { StudentHealthPanel } from '../../../src/features/students/components/sensitivePanels/StudentHealthPanel.jsx'
import { StudentPcActivitiesPanel } from '../../../src/features/students/components/sensitivePanels/StudentPcActivitiesPanel.jsx'
import { renderWithProviders } from '../../helpers/render.jsx'
import { createFetchRouter, jsonResponse } from '../../helpers/http.js'

function renderPanel(panel) {
  return renderWithProviders(<ConfirmProvider>{panel}</ConfirmProvider>)
}

describe('StudentHealthPanel mutations', () => {
  it('creates a health note and a health record', async () => {
    sessionStorage.setItem('pii-reveal:student-health:student-1', String(Date.now()))
    const fetchMock = createFetchRouter([
      { path: '/api/admin/students/student-1/health-record', response: ({ method }) => method === 'POST' ? jsonResponse({ data: { blood_type: null, needs_assistance: true } }) : jsonResponse({ data: null }) },
      { path: '/api/admin/students/student-1/health-notes?category=HEALTH_INFO', response: jsonResponse({ data: [] }) },
      { path: '/api/admin/students/student-1/health-notes?category=DIETARY_HABITS', response: jsonResponse({ data: [] }) },
      { path: '/api/admin/students/student-1/health-notes', method: 'POST', response: jsonResponse({ data: { id: 'note-1' } }) },
    ])
    globalThis.fetch = fetchMock
    const { user } = renderPanel(<StudentHealthPanel studentId="student-1" canWrite canViewSensitive />)
    expect(await screen.findByText('No health notes yet.')).toBeVisible()

    await user.click(screen.getByRole('button', { name: 'Health Information actions' }))
    await user.click(screen.getByRole('button', { name: 'Add Health Info Note' }))
    const dialog = screen.getByRole('dialog', { name: 'New Health Note' })
    expect(within(dialog).queryByText('Category')).not.toBeInTheDocument()
    await user.type(dialog.querySelector('[data-field="description"] textarea'), 'Updated health information')
    await user.click(screen.getByRole('button', { name: 'Save' }))

    await waitFor(() => expect(fetchMock.mock.calls.some(([url, options]) =>
      url.endsWith('/health-notes') && options.method === 'POST' &&
      JSON.parse(options.body).category === 'HEALTH_INFO',
    )).toBe(true))

    await user.click(screen.getByRole('button', { name: 'Health Information actions' }))
    await user.click(screen.getByRole('button', { name: 'Create Health Info' }))
    const bloodTypeDialog = screen.getByRole('dialog', { name: 'Create Health Information' })
    await user.click(within(bloodTypeDialog).getByRole('button', { name: 'Select Blood Type' }))
    await user.click(screen.getByRole('option', { name: 'A' }))
    await user.click(within(bloodTypeDialog).getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(fetchMock.mock.calls.some(([url, options]) =>
      url.endsWith('/health-record') && options.method === 'POST' &&
      JSON.parse(options.body).blood_type === 'A',
    )).toBe(true))
  })

  it('takes the height and the weight with one decimal at most, says what is out of range, and sends an empty box as taking the measure away', async () => {
    sessionStorage.setItem('pii-reveal:student-health:student-1', String(Date.now()))
    const fetchMock = createFetchRouter([
      { path: '/api/admin/students/student-1/health-record', response: ({ method }) => method === 'PATCH' ? jsonResponse({ data: { blood_type: null, needs_assistance: false, height_cm: 153.5, weight_kg: null } }) : jsonResponse({ data: { blood_type: null, needs_assistance: false, height_cm: null, weight_kg: 57 } }) },
      { path: '/api/admin/students/student-1/health-notes?category=HEALTH_INFO', response: jsonResponse({ data: [] }) },
      { path: '/api/admin/students/student-1/health-notes?category=DIETARY_HABITS', response: jsonResponse({ data: [] }) },
    ])
    globalThis.fetch = fetchMock
    const { user } = renderPanel(<StudentHealthPanel studentId="student-1" canWrite canViewSensitive />)
    expect(await screen.findByText('57 kg')).toBeVisible()
    expect(screen.getAllByText('Not measured')).toHaveLength(1)

    await user.click(screen.getByRole('button', { name: 'Health Information actions' }))
    await user.click(screen.getByRole('button', { name: 'Edit Health Info' }))
    const dialog = screen.getByRole('dialog', { name: 'Edit Health Information' })
    const height = within(dialog).getByPlaceholderText('e.g. 153.5')
    const weight = within(dialog).getByPlaceholderText('e.g. 57')
    await user.type(height, '15x3.57')
    expect(height).toHaveValue('153.5')
    await user.clear(weight)
    await user.type(height, '9')
    await user.clear(height)
    await user.type(height, '10')
    expect(within(dialog).getByText('Height is between 30 and 250.')).toBeVisible()
    await user.clear(height)
    await user.type(height, '153.5')
    await user.click(within(dialog).getByRole('button', { name: 'Save' }))

    await waitFor(() => expect(fetchMock.mock.calls.some(([url, options]) => url.endsWith('/health-record') && options.method === 'PATCH' && JSON.stringify(JSON.parse(options.body)) === JSON.stringify({ needs_assistance: false, height_cm: 153.5, weight_kg: null }))).toBe(true))
  })

  it('edits health data without delete or restore controls', async () => {
    sessionStorage.setItem('pii-reveal:student-health:student-1', String(Date.now()))
    const note = {
      id: 'note-1', category: 'HEALTH_INFO', description: 'Asthma plan', status: 'ACTIVE',
      noted_date: '2026-09-01T00:00:00.000Z', resolved_date: null, deleted_at: null,
    }
    const fetchMock = createFetchRouter([
      { path: '/api/admin/students/student-1/health-record', response: jsonResponse({ data: { blood_type: 'O', needs_assistance: false } }) },
      { path: '/api/admin/students/student-1/health-notes?category=HEALTH_INFO', response: jsonResponse({ data: [note] }) },
      { path: '/api/admin/students/student-1/health-notes?category=DIETARY_HABITS', response: jsonResponse({ data: [] }) },
      { path: '/api/admin/students/student-1/health-notes/note-1', method: 'PATCH', response: jsonResponse({ data: note }) },
    ])
    globalThis.fetch = fetchMock
    const { user } = renderPanel(<StudentHealthPanel studentId="student-1" canWrite canViewSensitive />)
    expect(await screen.findByText('Asthma plan')).toBeVisible()

    await user.click(screen.getByRole('button', { name: 'Edit' }))
    const dialog = screen.getByRole('dialog', { name: 'Edit Health Note' })
    await user.clear(dialog.querySelector('[data-field="description"] textarea'))
    await user.type(dialog.querySelector('[data-field="description"] textarea'), 'Updated asthma plan')
    await user.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(fetchMock.mock.calls.some(([url, options]) =>
      url.endsWith('/health-notes/note-1') && options.method === 'PATCH',
    )).toBe(true))

    expect(screen.queryByRole('button', { name: 'Delete' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Restore' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'More Actions' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Health Information actions' })).toBeVisible()
  })
})

describe('StudentPcActivitiesPanel', () => {
  it('has no actions menu for one who cannot write, and one menu for the two actions of one who can', async () => {
    sessionStorage.setItem('pii-reveal:student-health:student-1', String(Date.now()))
    globalThis.fetch = createFetchRouter([
      { path: '/api/admin/students/student-1/health-record', response: jsonResponse({ data: null }) },
      { path: '/api/admin/students/student-1/health-notes?category=HEALTH_INFO', response: jsonResponse({ data: [] }) },
      { path: '/api/admin/students/student-1/health-notes?category=DIETARY_HABITS', response: jsonResponse({ data: [] }) },
    ])
    const reader = renderPanel(<StudentHealthPanel studentId="student-1" canViewSensitive />)
    expect(await screen.findByText('No health notes yet.')).toBeVisible()
    expect(screen.queryByRole('button', { name: 'Health Information actions' })).not.toBeInTheDocument()
    reader.unmount()

    const writer = renderPanel(<StudentHealthPanel studentId="student-1" canWrite canViewSensitive />)
    await writer.user.click(await screen.findByRole('button', { name: 'Health Information actions' }))
    expect(screen.getByRole('button', { name: 'Create Health Info' })).toBeVisible()
    expect(screen.getByRole('button', { name: 'Add Health Info Note' })).toBeVisible()
  })

  it('is read-only: shows room, mentors, year, and expiry, with no write controls', async () => {
    const activity = {
      id: 'pc-1', day: 'MONDAY', activity_id: 'activity-1', activity: 'Reading Club',
      mentors: [{ id: 'employee-mentor-1', name: 'Taylor Mentor', type: 'EMPLOYEE' }],
      academic_year_id: 'year-1', room_id: 'room-1', room_name: 'Reading Club',
      start_date: '2026-07-01T00:00:00.000Z', expires_at: '2027-01-05T00:00:00.000Z',
      status: 'ACTIVE', deleted_at: null,
    }
    const yearsRoute = { path: /^\/api\/admin\/academic-years(?:\?.*)?$/, response: jsonResponse({ data: [{ id: 'year-1', name: '2026/2027' }] }) }
    const fetchMock = createFetchRouter([
      { path: '/api/admin/students/student-1/pc-activities?is_deleted=false', response: jsonResponse({ data: [activity] }) },
      yearsRoute,
    ])
    globalThis.fetch = fetchMock
    const { user } = renderPanel(<StudentPcActivitiesPanel studentId="student-1" />)
    expect(await screen.findByText('Reading Club')).toBeVisible()
    expect(screen.getByText('/ Reading Club')).toBeVisible()
    expect(screen.getByRole('link', { name: 'Taylor Mentor' })).toHaveAttribute('href', '/employees/employee-mentor-1')
    expect(screen.getByText(/2026\/2027/)).toBeVisible()
    expect(screen.getByText(/Expires/)).toBeVisible()
    expect(screen.queryByRole('link', { name: 'Grade 5A' })).not.toBeInTheDocument()

    expect(screen.queryByRole('button', { name: 'Activity' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Edit' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Restore' })).not.toBeInTheDocument()

    const historyFetch = createFetchRouter([
      { path: '/api/admin/students/student-1/pc-activities?is_deleted=true', response: jsonResponse({ data: [{ ...activity, deleted_at: '2026-09-01T00:00:00.000Z' }] }) },
      yearsRoute,
    ])
    globalThis.fetch = historyFetch
    await user.click(screen.getByRole('switch', { name: 'Show Removed' }))
    expect(await screen.findByText('Removed')).toBeVisible()
  })

  it('shows an empty state pointing to PC Activity Rooms', async () => {
    const fetchMock = createFetchRouter([
      { path: '/api/admin/students/student-1/pc-activities?is_deleted=false', response: jsonResponse({ data: [] }) },
      { path: /^\/api\/admin\/academic-years(?:\?.*)?$/, response: jsonResponse({ data: [] }) },
    ])
    globalThis.fetch = fetchMock
    renderPanel(<StudentPcActivitiesPanel studentId="student-1" />)
    expect(
      await screen.findByText('No PC activities yet. Assign one from PC Activity Rooms instead.'),
    ).toBeVisible()
  })
})
