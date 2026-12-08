import { describe, expect, it, mock, spyOn } from 'bun:test'
import * as toastLib from '../../../src/lib/toast.js'
import { screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { AuthContext } from '../../../src/features/auth/context/authContext.js'
import { ConfirmProvider } from '../../../src/components/ui/ConfirmDialog.jsx'
import { TeacherAssignmentsSection } from '../../../src/features/academic/components/TeacherAssignmentsSection.jsx'
import { ClassDetailPage } from '../../../src/features/academic/pages/ClassDetailPage.jsx'
import { renderWithProviders } from '../../helpers/render.jsx'
import { createFetchRouter, jsonResponse } from '../../helpers/http.js'
import {
  academicYears,
  classFixture,
  enrollmentFixture,
  grades,
  paging,
  superAdminUser,
  teachingEmployees,
  viewerUser,
} from '../../fixtures/academic.js'

const activeAssignment = {
  id: 'assignment-1',
  role: 'HOMEROOM',
  subject: null,
  start_date: '2026-07-01T00:00:00.000Z',
  end_date: null,
  employee: {
    id: 'employee-home',
    employee_id: 'EMP-001',
    full_name: 'Hana Homeroom',
  },
}

function renderAcademic(ui, { user = superAdminUser } = {}) {
  return renderWithProviders(
    <AuthContext.Provider value={{ user }}>
      <ConfirmProvider>{ui}</ConfirmProvider>
    </AuthContext.Provider>,
  )
}

function renderClassDetail(user = superAdminUser) {
  return renderWithProviders(
    <AuthContext.Provider value={{ user }}>
      <ConfirmProvider>
        <MemoryRouter initialEntries={['/academic/classes/class-1']}>
          <Routes>
            <Route path="/academic/classes/:classId" element={<ClassDetailPage />} />
          </Routes>
        </MemoryRouter>
      </ConfirmProvider>
    </AuthContext.Provider>,
    { withRouter: false },
  )
}

function classDetailRoutes({ klass = classFixture(), assignments = [activeAssignment], enrollments = [enrollmentFixture()] } = {}) {
  return [
    { path: '/api/admin/classes/class-1', response: jsonResponse({ data: klass }) },
    { path: '/api/admin/classes/class-1/teacher-assignments', response: jsonResponse({ data: assignments }) },
    { path: /^\/api\/admin\/enrollments\?.*class_id=class-1/, response: jsonResponse({ data: enrollments, paging }) },
    { path: /^\/api\/admin\/grades(?:\?.*)?$/, response: jsonResponse({ data: grades }) },
    { path: /^\/api\/admin\/employees(?:\?.*)?$/, response: jsonResponse({ data: teachingEmployees, paging: { ...paging, total_item: teachingEmployees.length } }) },
    { path: /^\/api\/admin\/job-levels(?:\?.*)?$/, response: jsonResponse({ data: [{ id: 'level-1', name: 'Teacher', is_teaching_role: true }] }) },
    { path: /^\/api\/admin\/classes(?:\?.*)?$/, response: jsonResponse({ data: [klass] }) },
    { path: /^\/api\/admin\/academic-years(?:\?.*)?$/, response: jsonResponse({ data: academicYears }) },
    { path: '/api/admin/support-assignments/caseload', response: jsonResponse({ data: [] }) },
    { path: '/api/admin/support-assignments/active-student-ids?student_ids=student-1', response: jsonResponse({ data: [] }) },
  ]
}

// The subjects the form of the teacher assignment offers.
const subjectsRoute = {
  path: /^\/api\/admin\/subjects(?:\?.*)?$/,
  response: () => jsonResponse({ data: [{ id: 'subject-art', name: 'Art', created_at: '2026-01-01T00:00:00.000Z', updated_at: '2026-01-01T00:00:00.000Z' }, { id: 'subject-science', name: 'Science', created_at: '2026-01-01T00:00:00.000Z', updated_at: '2026-01-01T00:00:00.000Z' }], paging: { current_page: 1, total_page: 1, total_item: 2, size: 100 } }),
}

describe('ClassDetailPage', () => {
  it('loads class, teacher, roster, and option data with permission-aware actions', async () => {
    const fetchMock = createFetchRouter(classDetailRoutes())
    globalThis.fetch = fetchMock
    const { queryClient } = renderClassDetail()

    expect(screen.getByRole('heading', { level: 1, name: 'Class Detail' })).toBeVisible()
    expect(await screen.findByRole('heading', { level: 1, name: 'Grade 1A' })).toBeVisible()
    expect(screen.getAllByText('Hana Homeroom')).not.toHaveLength(0)
    expect(screen.getAllByText('Ari Student')).not.toHaveLength(0)
    expect(screen.getByRole('button', { name: 'Edit class' })).toBeEnabled()
    expect(screen.getByRole('button', { name: 'Enroll student' })).toBeEnabled()
    expect(fetchMock.mock.calls.some(([url]) => String(url).includes('/api/admin/enrollments?class_id=class-1'))).toBe(true)
    await waitFor(() => expect(queryClient.isFetching()).toBe(0))
  })

  it('shows the students table with its own NIS, grade, gender, status and duration columns', async () => {
    globalThis.fetch = createFetchRouter(classDetailRoutes())
    const { queryClient } = renderClassDetail()
    await screen.findByRole('heading', { level: 1, name: 'Grade 1A' })
    await screen.findByText('Ari Student')

    for (const header of ['Student', 'NIS', 'Grade', 'Gender', 'Status', 'SE Teacher', 'Duration', 'Actions']) {
      expect(screen.getAllByRole('columnheader', { name: new RegExp(`^${header}$`) }).length).toBeGreaterThan(0)
    }
    // Actions sit last, after Duration, matching the header order.
    const headers = screen.getAllByRole('columnheader').map((cell) => cell.textContent.trim()).filter(Boolean)
    const studentsHeaders = headers.slice(headers.indexOf('Student'))
    expect(studentsHeaders.at(-1)).toBe('Actions')
    expect(studentsHeaders.indexOf('Duration')).toBeLessThan(studentsHeaders.indexOf('Actions'))
    await waitFor(() => expect(queryClient.isFetching()).toBe(0))
  })

  it('keeps View student in the Actions menu of a student whose enrollment is closed', async () => {
    const transferred = enrollmentFixture({
      id: 'enrollment-2',
      enrollment_status: 'TRANSFERRED',
      end_date: '2026-12-05T00:00:00.000Z',
      student: { ...enrollmentFixture().student, id: 'student-2', full_name: 'Tia Transfer', status: 'TRANSFERRED' },
    })
    globalThis.fetch = createFetchRouter([
      ...classDetailRoutes({ enrollments: [transferred] }),
      { path: /active-student-ids/, response: jsonResponse({ data: [] }) },
    ])
    const { user, queryClient } = renderClassDetail()
    await screen.findByText('Tia Transfer')

    await user.click(screen.getByRole('button', { name: 'Actions for Tia Transfer' }))
    expect(await screen.findByRole('button', { name: 'View student' })).toBeVisible()
    // Nothing that changes a closed enrollment is offered.
    for (const name of ['Edit date', 'Promote', 'Move', 'Close']) {
      expect(screen.queryByRole('button', { name })).not.toBeInTheDocument()
    }
    await waitFor(() => expect(queryClient.isFetching()).toBe(0))
  })

  it('hides mutations for viewers and renders empty related sections', async () => {
    globalThis.fetch = createFetchRouter([
      ...classDetailRoutes({ assignments: [] }).filter((route) => !String(route.path).includes('enrollments')),
      { path: /^\/api\/admin\/enrollments\?.*class_id=class-1/, response: jsonResponse({ data: [], paging: { ...paging, total_item: 0 } }) },
    ])
    const { queryClient } = renderClassDetail(viewerUser)

    expect(await screen.findByRole('heading', { level: 1, name: 'Grade 1A' })).toBeVisible()
    expect(screen.getByText('No teacher assigned to this class yet.')).toBeVisible()
    expect(screen.getByText('No students enrolled in this class.')).toBeVisible()
    expect(screen.queryByRole('button', { name: 'Edit class' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Assign teacher' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Enroll student' })).not.toBeInTheDocument()
    await waitFor(() => expect(queryClient.isFetching()).toBe(0))
  })

  it('shows student summary without fetching identities for workforce-only access', async () => {
    const fetchMock = createFetchRouter(classDetailRoutes())
    globalThis.fetch = fetchMock
    renderClassDetail({
      ...superAdminUser,
      role: 'DATABASE_ADMIN',
      unit_id: 'unit-elementary',
      can_view_student_data: false,
      can_view_employee_data: true,
      can_manage_teacher_assignments: true,
    })

    expect(await screen.findByRole('heading', { level: 1, name: 'Grade 1A' })).toBeVisible()
    expect(screen.getByText((content) => content.includes('1 active student') && content.includes('enrolled'))).toBeVisible()
    expect(screen.getByText(/Student identities require Student access/)).toBeVisible()
    expect(fetchMock.mock.calls.some(([url]) => String(url).includes('/api/admin/enrollments?'))).toBe(false)
  })

  it('shows restricted teacher summary without fetching workforce for student-only access', async () => {
    const fetchMock = createFetchRouter(classDetailRoutes())
    globalThis.fetch = fetchMock
    renderClassDetail({
      ...superAdminUser,
      role: 'VIEWER',
      unit_id: 'unit-elementary',
      can_view_student_data: true,
      can_view_employee_data: false,
    })

    expect(await screen.findByRole('heading', { level: 1, name: 'Grade 1A' })).toBeVisible()
    expect(screen.getByText(/Teacher identities are hidden/)).toBeVisible()
    expect(fetchMock.mock.calls.some(([url]) => String(url).includes('/teacher-assignments'))).toBe(false)
    expect(fetchMock.mock.calls.some(([url]) => String(url).includes('/api/admin/employees'))).toBe(false)
    expect(fetchMock.mock.calls.some(([url]) => String(url).includes('/api/admin/interns'))).toBe(false)
  })

  it('offers Add SE Teacher only for students with a completed Special Needs profile', async () => {
    const baseEnrollment = enrollmentFixture()
    const profiled = {
      ...baseEnrollment,
      student: { ...baseEnrollment.student, special_needs_status: 'PROFILED' },
    }
    globalThis.fetch = createFetchRouter(classDetailRoutes({ enrollments: [profiled] }))
    const first = renderClassDetail()
    await screen.findByText('Ari Student')
    await first.user.click(screen.getByRole('checkbox', { name: 'Select Ari Student' }))
    await first.user.click(screen.getByRole('button', { name: 'Bulk Actions' }))
    expect(screen.getByText('Add SE teacher')).toBeVisible()
    first.unmount()

    globalThis.fetch = createFetchRouter(classDetailRoutes({ enrollments: [baseEnrollment] }))
    const second = renderClassDetail()
    await screen.findByText('Ari Student')
    await second.user.click(screen.getByRole('checkbox', { name: 'Select Ari Student' }))
    await second.user.click(screen.getByRole('button', { name: 'Bulk Actions' }))
    expect(screen.queryByText('Add SE teacher')).not.toBeInTheDocument()
  })
})

describe('assigning several teachers from the class page', () => {
  it('assigns each one on its own and says which did not go through', async () => {
    const posted = []
    const success = spyOn(toastLib, 'showSuccessToast').mockImplementation(() => {})
    const failure = spyOn(toastLib, 'showErrorToast').mockImplementation(() => {})
    globalThis.fetch = createFetchRouter([
      ...classDetailRoutes(),
      {
        path: /^\/api\/admin\/classes\/class-1\/teacher-candidates(?:\?.*)?$/,
        response: () => jsonResponse({ data: teachingEmployees, paging: { current_page: 1, total_page: 1, total_item: 2, size: 10 } }),
      },
      {
        path: '/api/admin/classes/class-1/teachers',
        method: 'POST',
        response: ({ options }) => {
          const body = JSON.parse(options.body)
          posted.push(body.employee_id)
          return body.employee_id === 'employee-science'
            ? jsonResponse({ errors: 'Already has a homeroom class this year.' }, 400)
            : jsonResponse({ data: { id: 'new-assignment' } })
        },
      },
    ])
    const { user } = renderClassDetail()
    await screen.findByRole('heading', { level: 1, name: 'Grade 1A' })
    await user.click(screen.getByRole('button', { name: 'Assign teacher' }))
    const dialog = await screen.findByRole('dialog', { name: 'Assign Teacher' })
    await user.click(await within(dialog).findByRole('checkbox', { name: 'Select all 2 on this page' }))
    await user.click(within(dialog).getByRole('button', { name: 'Add 2 assignments' }))
    const confirmDialog = await screen.findByRole('dialog', { name: 'Confirm teacher assignments' })
    await user.click(within(confirmDialog).getByRole('button', { name: 'Add 2 assignments' }))
    await waitFor(() => expect(posted).toEqual(['employee-home', 'employee-science']))
    await waitFor(() => expect(success).toHaveBeenCalledWith('Teacher assigned.'))
    await waitFor(() => expect(failure).toHaveBeenCalled())
    expect(failure.mock.calls[0][0].message).toMatch(/Sari Science: Already has a homeroom class this year\./)
    success.mockRestore()
    failure.mockRestore()
  })
})

describe('TeacherAssignmentsSection', () => {
  it('lists teacher candidates from the server by role and derives subject payloads', async () => {
    const onAssign = mock(() => {})
    const fetchMock = createFetchRouter([
      subjectsRoute,
      {
        path: /^\/api\/admin\/classes\/class-1\/teacher-candidates(?:\?.*)?$/,
        response: ({ url }) => {
          const subject = url.includes('role=SUBJECT_TEACHER')
          const data = subject
            ? teachingEmployees.filter((employee) => employee.id !== 'employee-home')
            : teachingEmployees
          return jsonResponse({ data, paging: { current_page: 1, total_page: 1, total_item: data.length, size: 10 } })
        },
      },
    ])
    globalThis.fetch = fetchMock
    const { user } = renderAcademic(
      <TeacherAssignmentsSection
        assignments={[]}
        currentClassId="class-1"
        academicYearStartDate="2026-07-01T00:00:00.000Z"
        canWrite
        onAssign={onAssign}
        onEnd={() => {}}
        onRemove={() => {}}
        onReopen={() => {}}
        onBulkMove={() => {}}
      />,
    )

    await user.click(screen.getByRole('button', { name: 'Assign teacher' }))
    const dialog = screen.getByRole('dialog', { name: 'Assign Teacher' })
    expect(within(dialog).getByRole('button', { name: 'Add assignment' })).toBeDisabled()
    await user.click(within(dialog).getByRole('button', { name: 'Homeroom' }))
    await user.click(screen.getByRole('option', { name: 'Subject Teacher' }))
    await waitFor(() =>
      expect(fetchMock.mock.calls.some(([url]) => String(url).includes('role=SUBJECT_TEACHER'))).toBe(true),
    )
    await user.click(await screen.findByRole('checkbox', { name: /Sari Science/ }))
    // The subject starts from the job position, shown in the same searchable select as the role.
    expect(within(dialog).getByRole('button', { name: 'Science' })).toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: 'Add assignment' }))
    const confirmDialog = screen.getByRole('dialog', { name: 'Confirm teacher assignment' })
    await user.click(within(confirmDialog).getByRole('button', { name: 'Add assignment' }))

    expect(onAssign).toHaveBeenCalledWith([
      {
        label: 'Sari Science',
        payload: expect.objectContaining({
          employee_id: 'employee-science',
          role: 'SUBJECT_TEACHER',
          subject: 'Science',
          start_date: '2026-07-01T00:00:00.000Z',
        }),
      },
    ])
  })

  it('takes the subject from the list of subjects, or one written that is not in it yet', async () => {
    const onAssign = mock(() => {})
    globalThis.fetch = createFetchRouter([
      subjectsRoute,
      {
        path: /^\/api\/admin\/classes\/class-1\/teacher-candidates(?:\?.*)?$/,
        response: () => jsonResponse({ data: teachingEmployees.filter((employee) => employee.id !== 'employee-home'), paging: { current_page: 1, total_page: 1, total_item: 1, size: 10 } }),
      },
    ])
    const { user } = renderAcademic(
      <TeacherAssignmentsSection
        assignments={[]}
        currentClassId="class-1"
        academicYearStartDate="2026-07-01T00:00:00.000Z"
        canWrite
        onAssign={onAssign}
        onEnd={() => {}}
        onRemove={() => {}}
        onReopen={() => {}}
        onBulkMove={() => {}}
      />,
    )
    // The dialog closes once the assignment is added, so each one opens it again.
    const openAndPick = async () => {
      await user.click(screen.getByRole('button', { name: 'Assign teacher' }))
      const dialog = screen.getByRole('dialog', { name: 'Assign Teacher' })
      if (within(dialog).queryByRole('button', { name: 'Homeroom' })) {
        await user.click(within(dialog).getByRole('button', { name: 'Homeroom' }))
        await user.click(screen.getByRole('option', { name: 'Subject Teacher' }))
      }
      await user.click(await screen.findByRole('checkbox', { name: /Sari Science/ }))
      return dialog
    }
    const confirm = async (dialog, expected) => {
      await user.click(within(dialog).getByRole('button', { name: 'Add assignment' }))
      const confirmDialog = screen.getByRole('dialog', { name: 'Confirm teacher assignment' })
      await user.click(within(confirmDialog).getByRole('button', { name: 'Add assignment' }))
      expect(onAssign).toHaveBeenLastCalledWith([expect.objectContaining({ payload: expect.objectContaining({ subject: expected }) })])
    }

    const first = await openAndPick()
    await user.click(within(first).getByRole('button', { name: 'Science' }))
    await user.click(await screen.findByRole('option', { name: 'Art' }))
    await confirm(first, 'Art')

    const second = await openAndPick()
    await user.click(within(second).getByRole('button', { name: 'Science' }))
    await user.type(screen.getByPlaceholderText('Search or add a subject'), 'Robotics')
    await user.click(await screen.findByRole('option', { name: /Robotics/ }))
    await confirm(second, 'Robotics')
  })

  it('shows an intern candidate returned for the Subject Teacher role', async () => {
    globalThis.fetch = createFetchRouter([
      {
        path: /^\/api\/admin\/classes\/class-1\/teacher-candidates(?:\?.*)?$/,
        response: () => jsonResponse({
          data: [
            {
              id: 'intern-art',
              workforce_type: 'INTERN',
              identity: { full_name: 'Ari Art' },
              employment: { job_position: 'Art Teacher', unit: 'Elementary', is_teaching_position: true },
            },
          ],
          paging: { current_page: 1, total_page: 1, total_item: 1, size: 10 },
        }),
      },
    ])
    const { user } = renderAcademic(
      <TeacherAssignmentsSection
        assignments={[]}
        currentClassId="class-1"
        academicYearStartDate="2026-07-01T00:00:00.000Z"
        canWrite
        onAssign={() => {}}
        onEnd={() => {}}
        onRemove={() => {}}
        onReopen={() => {}}
        onBulkMove={() => {}}
      />,
    )

    await user.click(screen.getByRole('button', { name: 'Assign teacher' }))
    const dialog = screen.getByRole('dialog', { name: 'Assign Teacher' })
    await user.click(within(dialog).getByRole('button', { name: 'Homeroom' }))
    await user.click(screen.getByRole('option', { name: 'Subject Teacher' }))
    expect(await screen.findByRole('checkbox', { name: /Ari Art \(Intern\)/ })).toBeVisible()
  })

  it('lays the teachers out like the students of Enroll Student, with checkboxes that carry over pages', async () => {
    const fetchMock = createFetchRouter([
      {
        path: /^\/api\/admin\/classes\/class-1\/teacher-candidates(?:\?.*)?$/,
        response: () =>
          jsonResponse({
            data: teachingEmployees,
            paging: { current_page: 1, total_page: 2, total_item: 14, size: 10 },
          }),
      },
    ])
    globalThis.fetch = fetchMock
    const { user } = renderAcademic(
      <TeacherAssignmentsSection
        assignments={[]}
        currentClassId="class-1"
        academicYearStartDate="2026-07-01T00:00:00.000Z"
        canWrite
        onAssign={() => {}}
        onEnd={() => {}}
        onRemove={() => {}}
        onReopen={() => {}}
        onBulkMove={() => {}}
      />,
    )

    await user.click(screen.getByRole('button', { name: 'Assign teacher' }))
    const dialog = screen.getByRole('dialog', { name: 'Assign Teacher' })
    expect(await within(dialog).findByText('Select all 2 on this page')).toBeVisible()
    expect(within(dialog).getByText(/Showing teachers and interns who can take the homeroom role/)).toBeVisible()
    expect(within(dialog).getByText('0 teachers selected.')).toBeVisible()
    // Each row can be opened in a new tab without leaving the dialog.
    const eye = within(dialog).getAllByTitle('Open teacher detail in a new tab')[0]
    expect(eye).toHaveAttribute('target', '_blank')
    expect(eye.getAttribute('href')).toMatch(/^\/employees\/employee-/)

    await user.click(within(dialog).getByRole('checkbox', { name: /Hana Homeroom/ }))
    expect(within(dialog).getByText('1 teacher selected.')).toBeVisible()
    await user.click(within(dialog).getByRole('checkbox', { name: 'Select all 2 on this page' }))
    expect(within(dialog).getByText('2 teachers selected.')).toBeVisible()
    expect(within(dialog).getByRole('button', { name: 'Add 2 assignments' })).toBeEnabled()
    await user.click(within(dialog).getByRole('checkbox', { name: 'Select all 2 on this page' }))
    expect(within(dialog).getByText('0 teachers selected.')).toBeVisible()

    // The page bar sits inside the box and asks for the next page.
    await user.click(within(dialog).getByRole('button', { name: /Next/ }))
    await waitFor(() => expect(fetchMock.mock.calls.some(([url]) => String(url).includes('page=2'))).toBe(true))

    // A different role starts the choice again.
    await user.click(within(dialog).getByRole('checkbox', { name: /Hana Homeroom/ }))
    await user.click(within(dialog).getByRole('button', { name: 'Homeroom' }))
    await user.click(screen.getByRole('option', { name: 'Subject Teacher' }))
    expect(await within(dialog).findByText('0 teachers selected.')).toBeVisible()
  })

  it('assigns several teachers at once with the same role, subject and start date', async () => {
    const onAssign = mock(() => {})
    globalThis.fetch = createFetchRouter([
      {
        path: /^\/api\/admin\/classes\/class-1\/teacher-candidates(?:\?.*)?$/,
        response: () => jsonResponse({ data: teachingEmployees, paging: { current_page: 1, total_page: 1, total_item: 2, size: 10 } }),
      },
    ])
    const { user } = renderAcademic(
      <TeacherAssignmentsSection
        assignments={[]}
        currentClassId="class-1"
        academicYearStartDate="2026-07-01T00:00:00.000Z"
        canWrite
        onAssign={onAssign}
        onEnd={() => {}}
        onRemove={() => {}}
        onReopen={() => {}}
        onBulkMove={() => {}}
      />,
    )
    await user.click(screen.getByRole('button', { name: 'Assign teacher' }))
    const dialog = screen.getByRole('dialog', { name: 'Assign Teacher' })
    await user.click(await within(dialog).findByRole('checkbox', { name: 'Select all 2 on this page' }))
    await user.click(within(dialog).getByRole('button', { name: 'Add 2 assignments' }))
    const confirmDialog = screen.getByRole('dialog', { name: 'Confirm teacher assignments' })
    expect(within(confirmDialog).getByText(/2 people will be assigned as Homeroom: Hana Homeroom, Sari Science/)).toBeVisible()
    await user.click(within(confirmDialog).getByRole('button', { name: 'Add 2 assignments' }))
    expect(onAssign).toHaveBeenCalledTimes(1)
    const items = onAssign.mock.calls[0][0]
    expect(items.map((item) => item.payload.employee_id)).toEqual(['employee-home', 'employee-science'])
    expect(items.every((item) => item.payload.role === 'HOMEROOM' && item.payload.start_date === '2026-07-01T00:00:00.000Z')).toBe(true)
  })

  it('shows position, unit, status and duration columns, and sorts, searches and filters teachers', async () => {
    const mk = (id, name, extra = {}) => ({
      ...activeAssignment,
      id,
      workforce_member: { id: `emp-${id}`, type: 'EMPLOYEE', employee_id: `E-${id}`, full_name: name },
      employee: { id: `emp-${id}`, employee_id: `E-${id}`, full_name: name },
      job_position_name: 'Art Teacher',
      unit_name: 'Elementary',
      ...extra,
    })
    const assignments = [
      mk('a1', 'Zed Zebra', { start_date: '2026-07-01T00:00:00.000Z', end_date: null }),
      mk('a2', 'Amy Alpha', { start_date: '2026-07-02T00:00:00.000Z', end_date: '2026-08-01T00:00:00.000Z', job_position_name: 'Science Teacher' }),
    ]
    const { user } = renderAcademic(
      <TeacherAssignmentsSection
        assignments={assignments}
        canWrite
        currentClassId="class-1"
        onAssign={() => {}}
        onEnd={() => {}}
        onRemove={() => {}}
        onReopen={() => {}}
        onBulkMove={() => {}}
      />,
    )

    for (const header of ['Teacher', 'Job position', 'Unit', 'Role', 'Status', 'Duration']) {
      expect(screen.getByRole('columnheader', { name: new RegExp(`^${header}$`) })).toBeVisible()
    }
    expect(screen.getByText('Science Teacher')).toBeVisible()
    expect(screen.getAllByText('Elementary').length).toBeGreaterThan(0)

    const names = () => screen.getAllByRole('link').map((link) => link.textContent).filter((text) => /Zed|Amy/.test(text))
    // Newest start first by default; sorting by Teacher puts Amy first.
    expect(names()).toEqual(['Amy Alpha', 'Zed Zebra'])
    await user.click(screen.getByRole('button', { name: /^Teacher$/ }))
    expect(names()[0]).toBe('Amy Alpha')

    await user.type(screen.getByLabelText('Search teachers'), 'zebra')
    expect(names()).toEqual(['Zed Zebra'])
    await user.clear(screen.getByLabelText('Search teachers'))
    expect(names()).toHaveLength(2)
  })

  it('uses bulk selection for teacher assignment actions and next-year promotion', async () => {
    const endedAssignment = { ...activeAssignment, id: 'assignment-2', end_date: '2026-08-31T00:00:00.000Z' }
    const onBulkMove = mock(() => {})
    const targetClass = classFixture({
      id: 'class-2',
      name: 'Grade 1B',
      academic_year: {
        id: 'year-2027',
        name: '2027/2028',
        status: 'UPCOMING',
      },
    })
    // The promote window only opens within 30 days of the source academic
    // year's end - give this test's current class an end date inside that
    // window instead of the shared fixture's far-future one.
    const soonEndingAcademicYears = [
      { ...academicYears[0], end_date: new Date(Date.now() + 5 * 24 * 60 * 60 * 1000).toISOString() },
      academicYears[1],
    ]
    const { user } = renderAcademic(
      <TeacherAssignmentsSection
        assignments={[activeAssignment, endedAssignment]}
        teachingEmployees={teachingEmployees}
        canWrite
        currentClassId="class-1"
        moveTargetClassOptions={[classFixture(), targetClass]}
        academicYears={soonEndingAcademicYears}
        onAssign={() => {}}
        onBulkMove={onBulkMove}
      />,
    )

    expect(screen.queryByRole('button', { name: 'Assignment Actions' })).not.toBeInTheDocument()

    await user.click(screen.getAllByRole('checkbox', { name: 'Select Hana Homeroom' })[0])
    await user.click(screen.getByRole('button', { name: 'Bulk Actions' }))
    await user.click(screen.getByRole('button', { name: 'Promote to Next Class' }))
    const moveDialog = screen.getByRole('dialog', { name: 'Promote Teachers to Next Class' })
    await user.click(within(moveDialog).getByRole('button', { name: 'Select Class' }))
    await user.click(screen.getByRole('option', { name: /Grade 1B/ }))
    await user.click(within(moveDialog).getByRole('button', { name: 'Promote' }))
    expect(onBulkMove).toHaveBeenCalledWith(['assignment-1'], 'class-2')
  })

  it('submits bulk end and bulk remove from the Bulk Actions menu', async () => {
    const onBulkEnd = mock(() => {})
    const onBulkRemove = mock(() => {})
    const { user } = renderAcademic(
      <TeacherAssignmentsSection
        assignments={[activeAssignment]}
        teachingEmployees={teachingEmployees}
        canWrite
        currentClassId="class-1"
        moveTargetClassOptions={[classFixture()]}
        academicYears={academicYears}
        onAssign={() => {}}
        onBulkMove={() => {}}
        onBulkEnd={onBulkEnd}
        onBulkRemove={onBulkRemove}
        onBulkReopen={() => {}}
      />,
    )

    await user.click(screen.getAllByRole('checkbox', { name: 'Select Hana Homeroom' })[0])
    await user.click(screen.getByRole('button', { name: 'Bulk Actions' }))
    await user.click(screen.getByRole('button', { name: 'End Selected' }))
    const endDialog = screen.getByRole('dialog', { name: 'End Assignments' })
    expect(within(endDialog).getByText('1 assignment(s) will end on the selected date.')).toBeVisible()
    await user.click(within(endDialog).getByRole('button', { name: 'End' }))
    expect(onBulkEnd).toHaveBeenCalledWith(
      ['assignment-1'],
      `${new Date().toISOString().slice(0, 10)}T00:00:00.000Z`,
    )

    await user.click(screen.getAllByRole('checkbox', { name: 'Select Hana Homeroom' })[0])
    await user.click(screen.getByRole('button', { name: 'Bulk Actions' }))
    await user.click(screen.getByRole('button', { name: 'Remove Selected' }))
    const removeDialog = screen.getByRole('dialog', { name: 'Remove assignments' })
    await user.click(within(removeDialog).getByRole('button', { name: 'Remove' }))
    expect(onBulkRemove).toHaveBeenCalledWith(['assignment-1'])
  })

  it('submits bulk reopen from the Bulk Actions menu', async () => {
    const onBulkReopen = mock(() => {})
    const endedAssignment = { ...activeAssignment, end_date: '2026-08-01T00:00:00.000Z' }
    const { user } = renderAcademic(
      <TeacherAssignmentsSection
        assignments={[endedAssignment]}
        teachingEmployees={teachingEmployees}
        canWrite
        currentClassId="class-1"
        moveTargetClassOptions={[classFixture()]}
        academicYears={academicYears}
        onAssign={() => {}}
        onBulkMove={() => {}}
        onBulkEnd={() => {}}
        onBulkRemove={() => {}}
        onBulkReopen={onBulkReopen}
      />,
    )

    await user.click(screen.getAllByRole('checkbox', { name: 'Select Hana Homeroom' })[0])
    await user.click(screen.getByRole('button', { name: 'Bulk Actions' }))
    await user.click(screen.getByRole('button', { name: 'Reopen Selected' }))
    const reopenDialog = screen.getByRole('dialog', { name: 'Reopen assignments' })
    await user.click(within(reopenDialog).getByRole('button', { name: 'Reopen' }))
    expect(onBulkReopen).toHaveBeenCalledWith(['assignment-1'])
  })
})
