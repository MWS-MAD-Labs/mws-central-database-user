import { describe, expect, it } from 'bun:test'
import { screen, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { AuthContext } from '../../../src/features/auth/context/authContext.js'
import { ConfirmProvider } from '../../../src/components/ui/ConfirmDialog.jsx'
import { InternDetailPage } from '../../../src/features/interns/pages/InternDetailPage.jsx'
import { renderWithProviders } from '../../helpers/render.jsx'
import { createFetchRouter, jsonResponse } from '../../helpers/http.js'
import { superAdminUser } from '../../fixtures/employees.js'

function renderDetail(routes) {
  globalThis.fetch = createFetchRouter(routes)
  return renderWithProviders(
    <AuthContext.Provider value={{ user: superAdminUser }}>
      <ConfirmProvider>
        <MemoryRouter initialEntries={['/interns/intern-1']}>
          <Routes>
            <Route path="/interns/:internId" element={<InternDetailPage />} />
          </Routes>
        </MemoryRouter>
      </ConfirmProvider>
    </AuthContext.Provider>,
    { withRouter: false },
  )
}

describe('InternDetailPage for an archived intern', () => {
  it('shows the Archived screen with Restore, without Edit or Delete, and no stray toast text', async () => {
    const restored = []
    const { user } = renderDetail([
      { path: '/api/admin/interns/intern-1', response: jsonResponse({ errors: 'Intern is archived' }, 410) },
      {
        path: '/api/admin/interns/restore/intern-1',
        method: 'PATCH',
        response: () => {
          restored.push(1)
          return jsonResponse({ data: { id: 'intern-1' } })
        },
      },
    ])

    expect(await screen.findByText('This intern is archived.')).toBeVisible()
    expect(screen.queryByRole('button', { name: 'Delete' })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /Edit/ })).not.toBeInTheDocument()
    expect(screen.queryByText('Intern is archived')).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /Restore/ }))
    const dialog = await screen.findByRole('dialog', { name: 'Restore intern' })
    await user.click(within(dialog).getByRole('button', { name: 'Restore' }))

    await screen.findByText('This intern is archived.')
    expect(restored).toHaveLength(1)
  })
})
