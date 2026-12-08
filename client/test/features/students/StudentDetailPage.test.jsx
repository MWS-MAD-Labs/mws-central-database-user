import { describe, expect, it } from 'bun:test'
import { act, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { AuthContext } from '../../../src/features/auth/context/authContext.js'
import { ConfirmProvider } from '../../../src/components/ui/ConfirmDialog.jsx'
import { StudentDetailPage } from '../../../src/features/students/pages/StudentDetailPage.jsx'
import { rememberReveal } from '../../../src/lib/piiRevealMemory.js'
import { renderWithProviders } from '../../helpers/render.jsx'
import { createFetchRouter, jsonResponse } from '../../helpers/http.js'
import {
  elementaryDatabaseAdmin,
  studentFixture,
  studentFormOptions,
  superAdminUser,
} from '../../fixtures/students.js'

function detailRoutes({ student = studentFixture(), status = 200 } = {}) {
  return [
    {
      path: '/api/admin/students/student-1',
      response: ({ method }) => method === 'GET'
        ? jsonResponse(status === 200 ? { data: student } : { message: 'Unavailable' }, status)
        : jsonResponse({ data: student }),
    },
    { path: /^\/api\/admin\/grades(?:\?.*)?$/, response: jsonResponse({ data: studentFormOptions.grades }) },
    { path: /^\/api\/admin\/academic-years(?:\?.*)?$/, response: jsonResponse({ data: studentFormOptions.academicYears }) },
    { path: /^\/api\/admin\/classes(?:\?.*)?$/, response: jsonResponse({ data: [] }) },
    { path: '/api/admin/students/student-1/enrollments', response: jsonResponse({ data: [] }) },
    { path: '/api/admin/students/student-1/mutation-history', response: jsonResponse({ data: [] }) },
    { path: '/api/admin/students/student-1/parents?is_deleted=false', response: jsonResponse({ data: [] }) },
    { path: '/api/admin/students/student-1/pc-activities?is_deleted=false', response: jsonResponse({ data: [] }) },
    { path: '/api/admin/students/student-1/support-assignments', response: jsonResponse({ data: [] }) },
    { path: /^\/api\/admin\/employees(?:\?.*)?$/, response: jsonResponse({ data: [], paging: { total_page: 1 } }) },
    { path: '/api/admin/support-assignments/caseload', response: jsonResponse({ data: [] }) },
    { path: '/api/admin/students/student-1/deactivate', method: 'PATCH', response: jsonResponse({ data: { id: 'student-1', status: 'INACTIVE' } }) },
  ]
}

function renderDetail({ user = superAdminUser, routes = detailRoutes(), entry = '/students/student-1' } = {}) {
  const fetchMock = createFetchRouter(routes)
  globalThis.fetch = fetchMock
  return { ...renderWithProviders(
    <AuthContext.Provider value={{ user }}>
      <ConfirmProvider>
        <MemoryRouter initialEntries={[entry]}>
          <Routes>
            <Route path="/students/:studentId" element={<StudentDetailPage />} />
            <Route path="/students" element={<p>Student list destination</p>} />
          </Routes>
        </MemoryRouter>
      </ConfirmProvider>
    </AuthContext.Provider>,
    { withRouter: false },
  ), fetchMock }
}

describe('StudentDetailPage', () => {
  it('hides birth details until Show is confirmed, and logs the access once', async () => {
    const accessCalls = []
    const routes = [
      {
        path: '/api/admin/students/student-1/sensitive-fields/access',
        method: 'POST',
        response: () => {
          accessCalls.push(1)
          return jsonResponse({ data: { birth_place: 'Jakarta', birth_date: '2018-05-10T00:00:00.000Z' } })
        },
      },
      ...detailRoutes(),
    ]
    const { user } = renderDetail({ routes })

    await screen.findByText('Profile Details')
    expect(screen.queryByText('Jakarta')).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Show birth details' }))
    const confirmation = await screen.findByRole('dialog', { name: 'View sensitive fields' })
    await user.click(within(confirmation).getByRole('button', { name: 'View' }))

    expect(await screen.findByText('Jakarta')).toBeVisible()
    expect(accessCalls).toHaveLength(1)

    await user.click(screen.getByRole('button', { name: 'Hide birth details' }))
    expect(screen.queryByText('Jakarta')).not.toBeInTheDocument()
  })

  it('renders loading, student identity, actions, and privacy gates', async () => {
    renderDetail()
    expect(screen.getByText('Loading student...')).toBeVisible()

    expect(await screen.findByRole('heading', { level: 1, name: 'Ari Student' })).toBeVisible()
    expect(screen.getByRole('link', { name: /Edit/ })).toHaveAttribute('href', '/students/student-1/edit')
    expect(screen.getByRole('button', { name: 'Deactivate' })).toBeEnabled()
    expect(screen.getByRole('button', { name: 'Archive' })).toBeEnabled()
    expect(screen.queryByRole('button', { name: 'Change Photo' })).not.toBeInTheDocument()
    expect(screen.getByRole('tab', { name: 'Overview' })).toHaveAttribute('aria-selected', 'true')
    expect(screen.queryByRole('button', { name: 'Show Health Information' })).not.toBeInTheDocument()
    expect(screen.queryByText('No mutation history found.')).not.toBeInTheDocument()
  })

  it('mounts only the active tab and normalizes an invalid tab', async () => {
    const academic = renderDetail({ entry: '/students/student-1?tab=academic' })
    expect(await screen.findByRole('tab', { name: 'Academic' })).toHaveAttribute('aria-selected', 'true')
    expect(await screen.findByText('No mutation history found.')).toBeVisible()
    academic.unmount()

    renderDetail({ entry: '/students/student-1?tab=not-real' })
    expect(await screen.findByRole('tab', { name: 'Overview' })).toHaveAttribute('aria-selected', 'true')
  })

  it('loads sensitive panels only after their tab is opened', async () => {
    const healthRoutes = [
      { path: '/api/admin/students/student-1/health-record', response: jsonResponse({ errors: 'Not found' }, 404) },
      { path: '/api/admin/students/student-1/health-notes?category=HEALTH_INFO', response: jsonResponse({ data: [] }) },
      { path: '/api/admin/students/student-1/vaccine-records?is_deleted=false', response: jsonResponse({ data: [] }) },
      ...detailRoutes(),
    ]
    const { user, fetchMock } = renderDetail({ routes: healthRoutes })
    expect(fetchMock.mock.calls.some(([url]) => String(url).includes('/health-record'))).toBe(false)
    await user.click(await screen.findByRole('tab', { name: 'Health' }))
    expect(screen.getByRole('button', { name: 'Show Health Information' })).toBeVisible()
    expect(screen.getByRole('button', { name: 'Show Vaccine Records' })).toBeVisible()
  })

  it('shows read-only Special Education and links profile changes to Edit Student', async () => {
    const routes = [
      { path: '/api/admin/students/student-1/special-needs-profile', response: jsonResponse({ data: { student_id: 'student-1', needs: [{ need_type: 'LEARNING', description: 'Needs support.' }], learning_support_summary: null, accommodations: null, has_professional_report: false, report_date: null, identified_date: null } }) },
      ...detailRoutes(),
    ]
    const { user } = renderDetail({ routes, entry: '/students/student-1?tab=special-education' })
    await user.click(await screen.findByRole('button', { name: 'Show Special Needs Profile' }))
    await user.click(within(screen.getByRole('dialog', { name: 'View Special Needs profile' })).getByRole('button', { name: 'View' }))
    expect(await screen.findByText('Needs support.')).toBeVisible()
    expect(screen.getByRole('link', { name: 'Edit Student' })).toHaveAttribute('href', '/students/student-1/edit?section=special-needs')
    expect(screen.queryByRole('button', { name: 'Add Special Needs Profile' })).not.toBeInTheDocument()
  })

  it('renders a non-disclosing error state', async () => {
    renderDetail({ routes: detailRoutes({ status: 503 }) })
    expect(await screen.findByText('Student data is unavailable.')).toBeVisible()
    expect(screen.queryByRole('heading', { level: 1, name: 'Ari Student' })).not.toBeInTheDocument()
  })

  it('keeps an out-of-unit database admin read-only and hides sensitive panels', async () => {
    renderDetail({
      user: {
        ...elementaryDatabaseAdmin,
        can_write_student_data: true,
        can_view_sensitive_data: false,
      },
      routes: detailRoutes({
        student: studentFixture({ academic: { current_grade: 'Grade 7' } }),
      }),
    })
    await screen.findByRole('heading', { level: 1, name: 'Ari Student' })

    expect(screen.queryByRole('link', { name: /Edit/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Deactivate' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Archive' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Change Photo' })).not.toBeInTheDocument()
    expect(screen.queryByRole('tab', { name: 'Health' })).not.toBeInTheDocument()
    expect(screen.queryByRole('tab', { name: 'Special Education' })).not.toBeInTheDocument()
  })

  it('shows an Archived screen with Restore for an archived student, and opens the record after restoring', async () => {
    let archived = true
    const routes = [
      {
        path: '/api/admin/students/student-1',
        response: () => archived
          ? jsonResponse({ errors: 'Student is archived' }, 410)
          : jsonResponse({ data: studentFixture() }),
      },
      {
        path: '/api/admin/students/restore/student-1',
        method: 'PATCH',
        response: () => {
          archived = false
          return jsonResponse({ data: { id: 'student-1' } })
        },
      },
      ...detailRoutes().slice(1),
    ]
    const { user, fetchMock } = renderDetail({ routes })

    expect(await screen.findByText('This student is archived.')).toBeVisible()
    expect(screen.queryByRole('button', { name: 'Archive' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Deactivate' })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Edit' })).not.toBeInTheDocument()
    expect(screen.queryByText('Student is archived')).not.toBeInTheDocument()
    expect(fetchMock.mock.calls.some(([url]) => String(url).endsWith('/enrollments'))).toBe(false)

    // Restore sits in the corner of the header, where Archive was, and again on the screen itself.
    expect(screen.getAllByRole('button', { name: /Restore/ })).toHaveLength(2)
    await user.click(screen.getAllByRole('button', { name: /Restore/ })[0])
    const dialog = await screen.findByRole('dialog', { name: 'Restore student' })
    await user.click(within(dialog).getByRole('button', { name: 'Restore' }))

    expect(await screen.findByRole('heading', { level: 1, name: 'Ari Student' })).toBeVisible()
    expect(screen.getByRole('button', { name: 'Archive' })).toBeVisible()
    await act(async () => { await Promise.resolve() })
  })

  it('does not offer Restore to a role that cannot restore', async () => {
    const routes = [
      {
        path: '/api/admin/students/student-1',
        response: () => jsonResponse({ errors: 'Student is archived' }, 410),
      },
      ...detailRoutes().slice(1),
    ]
    renderDetail({ user: elementaryDatabaseAdmin, routes })

    expect(await screen.findByText('This student is archived.')).toBeVisible()
    expect(screen.queryByRole('button', { name: /Restore/ })).not.toBeInTheDocument()
  })

  it('does not ask for sensitive fields of an archived student, even when they were opened earlier in the session', async () => {
    rememberReveal('student-pii:student-1')
    const routes = [
      { path: '/api/admin/students/student-1', response: () => jsonResponse({ errors: 'Student is archived' }, 410) },
      ...detailRoutes().slice(1),
    ]
    const { fetchMock } = renderDetail({ routes })

    expect(await screen.findByText('This student is archived.')).toBeVisible()
    expect(fetchMock.mock.calls.some(([url]) => String(url).includes('/sensitive-fields/access'))).toBe(false)
  })

  it('confirms and submits deactivation', async () => {
    const { user, fetchMock } = renderDetail()
    await screen.findByRole('heading', { level: 1, name: 'Ari Student' })

    await user.click(screen.getByRole('button', { name: 'Deactivate' }))
    const dialog = screen.getByRole('dialog', { name: 'Deactivate student' })
    expect(dialog).toBeVisible()
    await user.click(within(dialog).getByRole('button', { name: 'Deactivate' }))

    await waitFor(() => expect(fetchMock.mock.calls.some(([url, options]) =>
      url === '/api/admin/students/student-1/deactivate' && options.method === 'PATCH',
    )).toBe(true))
    await act(async () => { await Promise.resolve() })
  })
})
