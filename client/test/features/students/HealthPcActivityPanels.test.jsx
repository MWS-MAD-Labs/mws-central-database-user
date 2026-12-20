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
      { path: '/api/admin/students/student-1/health-measurements', response: jsonResponse({ data: [] }) },
      { path: '/api/admin/students/student-1/health-notes?category=HEALTH_INFO', response: jsonResponse({ data: [] }) },
      { path: '/api/admin/students/student-1/health-notes?category=DIETARY_HABITS', response: jsonResponse({ data: [] }) },
      { path: '/api/admin/students/student-1/health-notes', method: 'POST', response: jsonResponse({ data: { id: 'note-1' } }) },
    ])
    globalThis.fetch = fetchMock
    const { user } = renderPanel(<StudentHealthPanel studentId="student-1" canWrite canViewSensitive />)
    expect(await screen.findByText('No health notes yet.')).toBeVisible()

    await user.click(screen.getByRole('button', { name: 'Add Health Information' }))
    const healthFormForNote = screen.getByRole('heading', { name: 'Add Health Information' }).closest('form')
    await user.click(within(healthFormForNote).getByRole('button', { name: 'Add Health Info Note' }))
    await user.type(healthFormForNote.querySelector('textarea'), 'Updated health information')
    await user.click(within(healthFormForNote).getByRole('button', { name: 'Save' }))

    await waitFor(() => expect(fetchMock.mock.calls.some(([url, options]) =>
      url.endsWith('/health-notes') && options.method === 'POST' &&
      JSON.parse(options.body).category === 'HEALTH_INFO',
    )).toBe(true))

    await user.click(screen.getByRole('button', { name: 'Add Health Information' }))
    const healthForm = screen.getByRole('heading', { name: 'Add Health Information' }).closest('form')
    await user.click(within(healthForm).getByRole('button', { name: 'Select Blood Type' }))
    await user.click(screen.getByRole('option', { name: 'A' }))
    await user.click(within(healthForm).getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(fetchMock.mock.calls.some(([url, options]) =>
      url.endsWith('/health-record') && options.method === 'POST' &&
      JSON.parse(options.body).blood_type === 'A',
    )).toBe(true))
  })

  it('takes the height and the weight with one decimal at most, validates the range, and saves a new measurement version', async () => {
    sessionStorage.setItem('pii-reveal:student-health:student-1', String(Date.now()))
    const fetchMock = createFetchRouter([
      { path: '/api/admin/students/student-1/health-record', response: jsonResponse({ data: { blood_type: null, needs_assistance: false, height_cm: 150, weight_kg: 57 } }) },
      { path: '/api/admin/students/student-1/health-measurements', response: jsonResponse({ data: [{ id: 'measurement-1', measured_at: '2026-01-01', height_cm: 150, weight_kg: 57, bmi: 25.3, corrects_measurement_id: null }] }) },
      { path: '/api/admin/students/student-1/health-notes?category=HEALTH_INFO', response: jsonResponse({ data: [] }) },
      { path: '/api/admin/students/student-1/health-notes?category=DIETARY_HABITS', response: jsonResponse({ data: [] }) },
    ])
    globalThis.fetch = fetchMock
    const { user } = renderPanel(<StudentHealthPanel studentId="student-1" canWrite canViewSensitive />)
    expect((await screen.findAllByText('57 kg')).length).toBe(2)

    await user.click(screen.getByRole('button', { name: 'Edit Health Information' }))
    const form = screen.getByRole('heading', { name: 'Edit Health Information' }).closest('form')
    const height = within(form).getByPlaceholderText('e.g. 153.5')
    await user.clear(height)
    await user.type(height, '15x3.57')
    expect(height).toHaveValue('153.5')
    expect(within(form).getByText('24.2')).toBeVisible()
    await user.type(height, '9')
    await user.clear(height)
    await user.type(height, '10')
    expect(within(form).getByText('Height is between 30 and 250.')).toBeVisible()
    await user.clear(height)
    await user.type(height, '153.5')
    await user.click(within(form).getByRole('button', { name: 'Save' }))

    await waitFor(() => expect(fetchMock.mock.calls.some(([url, options]) => url.endsWith('/health-measurements') && options.method === 'POST' && JSON.parse(options.body).height_cm === 153.5 && JSON.parse(options.body).weight_kg === 57)).toBe(true))
  })

  it('edits health data without delete or restore controls', async () => {
    sessionStorage.setItem('pii-reveal:student-health:student-1', String(Date.now()))
    const note = {
      id: 'note-1', category: 'HEALTH_INFO', description: 'Asthma plan', status: 'ACTIVE',
      noted_date: '2026-09-01T00:00:00.000Z', resolved_date: null, deleted_at: null,
    }
    const fetchMock = createFetchRouter([
      { path: '/api/admin/students/student-1/health-record', response: jsonResponse({ data: { blood_type: 'O', needs_assistance: false } }) },
      { path: '/api/admin/students/student-1/health-measurements', response: jsonResponse({ data: [] }) },
      { path: '/api/admin/students/student-1/health-notes?category=HEALTH_INFO', response: jsonResponse({ data: [note] }) },
      { path: '/api/admin/students/student-1/health-notes?category=DIETARY_HABITS', response: jsonResponse({ data: [] }) },
      { path: '/api/admin/students/student-1/health-notes/note-1', method: 'PATCH', response: jsonResponse({ data: note }) },
    ])
    globalThis.fetch = fetchMock
    const { user } = renderPanel(<StudentHealthPanel studentId="student-1" canWrite canViewSensitive />)
    expect(await screen.findByText('Asthma plan')).toBeVisible()

    await user.click(screen.getByRole('button', { name: 'Edit Health Information' }))
    const form = screen.getByRole('heading', { name: 'Edit Health Information' }).closest('form')
    const description = form.querySelector('textarea')
    await user.clear(description)
    await user.type(description, 'Updated asthma plan')
    await user.click(within(form).getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(fetchMock.mock.calls.some(([url, options]) =>
      url.endsWith('/health-notes/note-1') && options.method === 'PATCH',
    )).toBe(true))

    expect(screen.queryByRole('button', { name: 'Delete' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Restore' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'More Actions' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Edit Health Information' })).toBeVisible()
  })

  it('saves a correction as a new measurement version', async () => {
    sessionStorage.setItem('pii-reveal:student-health:student-1', String(Date.now()))
    const measurement = {
      id: 'measurement-1', measured_at: '2026-01-01T00:00:00.000Z', height_cm: 150, weight_kg: 57,
      bmi: 25.3, corrects_measurement_id: null,
    }
    const fetchMock = createFetchRouter([
      { path: '/api/admin/students/student-1/health-record', response: jsonResponse({ data: { blood_type: 'O', needs_assistance: false, height_cm: 150, weight_kg: 57 } }) },
      { path: '/api/admin/students/student-1/health-measurements', response: jsonResponse({ data: [measurement] }) },
      { path: '/api/admin/students/student-1/health-notes?category=HEALTH_INFO', response: jsonResponse({ data: [] }) },
      { path: '/api/admin/students/student-1/health-notes?category=DIETARY_HABITS', response: jsonResponse({ data: [] }) },
      { path: '/api/admin/students/student-1/health-measurements/measurement-1/correct', method: 'POST', response: jsonResponse({ data: { ...measurement, height_cm: 151, corrects_measurement_id: 'measurement-1' } }) },
    ])
    globalThis.fetch = fetchMock
    const { user } = renderPanel(<StudentHealthPanel studentId="student-1" canWrite canViewSensitive />)
    expect((await screen.findAllByText('25.3')).length).toBe(2)

    await user.click(screen.getByRole('button', { name: 'Correct Measurement' }))
    const form = screen.getAllByRole('heading', { name: 'Correct Measurement' })[0].closest('form')
    const height = within(form).getByPlaceholderText('e.g. 153.5')
    await user.clear(height)
    await user.type(height, '151')
    await user.click(within(form).getByRole('button', { name: 'Save' }))

    await waitFor(() => expect(fetchMock.mock.calls.some(([url, options]) =>
      url.endsWith('/health-measurements/measurement-1/correct') && options.method === 'POST' &&
      JSON.parse(options.body).height_cm === 151 && JSON.parse(options.body).weight_kg === 57,
    )).toBe(true))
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
    expect(screen.getByRole('button', { name: 'Add Health Information' })).toBeVisible()
    await writer.user.click(screen.getByRole('button', { name: 'Add Health Information' }))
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
