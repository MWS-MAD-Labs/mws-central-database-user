import { describe, expect, it } from 'bun:test'
import { screen, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { AuthContext } from '../../../src/features/auth/context/authContext.js'
import { ConfirmProvider } from '../../../src/components/ui/ConfirmDialog.jsx'
import { InternDetailPage } from '../../../src/features/interns/pages/InternDetailPage.jsx'
import { rememberReveal } from '../../../src/lib/piiRevealMemory.js'
import { renderWithProviders } from '../../helpers/render.jsx'
import { createFetchRouter, jsonResponse } from '../../helpers/http.js'

const superAdmin = { id: 'admin-1', type: 'admin', role: 'SUPER_ADMIN', can_view_employee_pii: true, can_write_employee_data: true }

const intern = {
  id: 'intern-1',
  unit_id: 'unit-1',
  identity: {
    full_name: 'Rina Intern',
    nick_name: 'Rina',
    email: 'rina@millennia21.id',
    mobile_phone: '0812',
    residential_address: 'Jakarta',
    education_level: 'S1',
    institution_name: 'Uni',
    major: 'Edu',
    graduation_year: 2024,
    can_view_pii: true,
  },
  employment: {
    unit: 'Elementary',
    job_position: 'Art Teacher',
    is_teaching_position: true,
    is_pc_mentor_eligible: false,
    pc_mentor_units: [],
    building: 'Main',
    join_date: '2026-01-01T00:00:00.000Z',
    end_date: '2027-01-01T00:00:00.000Z',
  },
  status: 'ACTIVE',
  notes: null,
  created_at: '2026-01-01T00:00:00.000Z',
}

function renderDetail(routes) {
  const fetchMock = createFetchRouter(routes)
  globalThis.fetch = fetchMock
  return {
    fetchMock,
    ...renderWithProviders(
      <AuthContext.Provider value={{ user: superAdmin }}>
        <ConfirmProvider>
          <MemoryRouter initialEntries={['/interns/intern-1']}>
            <Routes>
              <Route path="/interns/:internId" element={<InternDetailPage />} />
            </Routes>
          </MemoryRouter>
        </ConfirmProvider>
      </AuthContext.Provider>,
      { withRouter: false },
    ),
  }
}

const relatedRoute = {
  path: /^\/api\/admin\/interns\/intern-1\/(teaching-assignments|support-assignments|pc-activity-mentorships|mutation-history)/,
  response: jsonResponse({ data: [] }),
}

describe('InternDetailPage for an archived intern', () => {
  it('shows the Archived screen with Restore in the header, and opens the record once restored', async () => {
    let archived = true
    const { user, fetchMock } = renderDetail([
      {
        path: '/api/admin/interns/intern-1',
        response: () => archived
          ? jsonResponse({ errors: 'Intern is archived' }, 410)
          : jsonResponse({ data: intern }),
      },
      {
        path: '/api/admin/interns/restore/intern-1',
        method: 'PATCH',
        response: () => {
          archived = false
          return jsonResponse({ data: { id: 'intern-1' } })
        },
      },
      relatedRoute,
    ])

    expect(await screen.findByText('This intern is archived.')).toBeVisible()
    expect(screen.queryByRole('button', { name: 'Delete' })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /Edit/ })).not.toBeInTheDocument()
    expect(screen.queryByText('Intern is archived')).not.toBeInTheDocument()
    // Restore sits in the corner of the header, where Delete was, and again on the screen itself.
    expect(screen.getAllByRole('button', { name: /Restore/ })).toHaveLength(2)

    await user.click(screen.getAllByRole('button', { name: /Restore/ })[0])
    const dialog = await screen.findByRole('dialog', { name: 'Restore intern' })
    await user.click(within(dialog).getByRole('button', { name: 'Restore' }))

    expect(await screen.findByRole('heading', { level: 1, name: 'Rina Intern' })).toBeVisible()
    expect(screen.getByRole('button', { name: 'Delete' })).toBeVisible()
    expect(fetchMock.mock.calls.some(([url, options]) =>
      url === '/api/admin/interns/restore/intern-1' && options.method === 'PATCH',
    )).toBe(true)
  })

  it('does not ask for sensitive fields of an archived intern, even when they were opened earlier in the session', async () => {
    rememberReveal('intern:intern-1')
    const { fetchMock } = renderDetail([
      { path: '/api/admin/interns/intern-1', response: jsonResponse({ errors: 'Intern is archived' }, 410) },
      relatedRoute,
    ])

    expect(await screen.findByText('This intern is archived.')).toBeVisible()
    expect(fetchMock.mock.calls.some(([url]) => String(url).includes('/sensitive-fields/access'))).toBe(false)
  })
})
