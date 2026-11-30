import { describe, expect, it } from 'bun:test'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { AuthContext } from '../../../src/features/auth/context/authContext.js'
import { ConfirmProvider } from '../../../src/components/ui/ConfirmDialog.jsx'
import { GradesPanel } from '../../../src/features/academic/components/GradesPanel.jsx'
import { renderWithProviders } from '../../helpers/render.jsx'
import { createFetchRouter, jsonResponse } from '../../helpers/http.js'
import { paging, superAdminUser } from '../../fixtures/academic.js'

describe('GradesPanel', () => {
  it('shows a plain dash when a grade has no typical age', async () => {
    globalThis.fetch = createFetchRouter([
      {
        path: /^\/api\/admin\/grades(?:\?.*)?$/,
        response: jsonResponse({
          data: [
            { id: 'grade-1', name: 'Grade 1', level: 1, unit_id: 'u1', unit_name: 'Elementary', typical_age: null },
            { id: 'grade-2', name: 'Grade 2', level: 2, unit_id: 'u1', unit_name: 'Elementary', typical_age: 7 },
          ],
          paging,
        }),
      },
    ])
    renderWithProviders(
      <AuthContext.Provider value={{ user: superAdminUser }}>
        <ConfirmProvider>
          <GradesPanel />
        </ConfirmProvider>
      </AuthContext.Provider>,
    )
    const empty = (await screen.findByText('Grade 1')).closest('tr')
    const headers = screen.getAllByRole('columnheader').map((header) => header.textContent)
    const cells = within(empty).getAllByRole('cell')
    expect(cells[headers.indexOf('Typical Age')]).toHaveTextContent(/^-$/)
    expect(empty).not.toHaveTextContent('—')
    expect(within(screen.getByText('Grade 2').closest('tr')).getByText('7')).toBeVisible()
  })

  it('shows the subjects of a grade as a count and sets them as a whole', async () => {
    const calls = []
    globalThis.fetch = createFetchRouter([
      {
        path: /^\/api\/admin\/grades\/grade-1\/subjects$/,
        method: 'PUT',
        response: (request) => {
          calls.push(request)
          return jsonResponse({ data: { id: 'grade-1', name: 'Grade 1', level: 1, unit_id: 'u1', unit_name: 'Elementary', typical_age: null, subject_ids: ['s1', 's2'] } })
        },
      },
      {
        path: /^\/api\/admin\/subjects(?:\?.*)?$/,
        response: jsonResponse({ data: [{ id: 's1', name: 'Math' }, { id: 's2', name: 'Art' }], paging }),
      },
      {
        path: /^\/api\/admin\/grades(?:\?.*)?$/,
        response: jsonResponse({
          data: [{ id: 'grade-1', name: 'Grade 1', level: 1, unit_id: 'u1', unit_name: 'Elementary', typical_age: null, subject_ids: ['s1'] }],
          paging,
        }),
      },
    ])
    const user = userEvent.setup()
    renderWithProviders(
      <AuthContext.Provider value={{ user: superAdminUser }}>
        <ConfirmProvider>
          <GradesPanel />
        </ConfirmProvider>
      </AuthContext.Provider>,
    )
    const row = (await screen.findByText('Grade 1')).closest('tr')
    expect(within(row).getByText('1 Subjects')).toBeVisible()

    await user.click(within(row).getByRole('button', { name: 'Subjects' }))
    const art = await screen.findByText('Art')
    await user.click(art.closest('label').querySelector('input'))
    await user.click(screen.getByRole('button', { name: 'Save' }))

    await waitFor(() => expect(calls).toHaveLength(1))
    expect(JSON.parse(calls[0].options.body).subject_ids.sort()).toEqual(['s1', 's2'])
  })
})
