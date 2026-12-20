import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { EyeOff, Plus, Syringe } from 'lucide-react'
import { useState } from 'react'
import { Button } from '../../../../components/ui/Button.jsx'
import { useConfirm } from '../../../../components/ui/useConfirm.js'
import { DateField } from '../../../../components/ui/FormControls.jsx'
import { PanelMessage } from '../../../../components/ui/PanelMessage.jsx'
import { StatusBadge } from '../../../../components/ui/StatusBadge.jsx'
import { dateInputFromIso, isoFromDateInput } from '../../../../lib/form.js'
import { formatDate, formatStatus } from '../../../../lib/format.js'
import { forgetReveal, hasRecentReveal, rememberReveal } from '../../../../lib/piiRevealMemory.js'
import { studentSensitiveApi, vaccineTypes } from '../../api/studentSensitiveApi.js'
import { PanelFrame, SensitiveDataReveal } from './panelPrimitives.jsx'
import { invalidateStudentRelation } from './panelHelpers.js'

const studentVaccinePiiScope = (studentId) => `student-vaccine:${studentId}`

export function StudentVaccinePanel({ studentId, canWrite, canViewSensitive }) {
  const queryClient = useQueryClient()
  const confirm = useConfirm()
  const [revealed, setRevealed] = useState(
    () => Boolean(studentId) && hasRecentReveal(studentVaccinePiiScope(studentId)),
  )
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState({})
  const [baseline, setBaseline] = useState({})

  async function handleReveal() {
    const confirmed = await confirm({
      title: 'View vaccine records',
      description: 'View this student\'s vaccine records? This access is logged.',
      confirmLabel: 'View',
    })
    if (confirmed) {
      rememberReveal(studentVaccinePiiScope(studentId))
      setRevealed(true)
    }
  }

  const vaccinesQuery = useQuery({
    queryKey: ['students', studentId, 'vaccine-records'],
    queryFn: () => studentSensitiveApi.listVaccines(studentId),
    enabled: Boolean(studentId) && canViewSensitive && revealed,
  })
  const saveMutation = useMutation({
    meta: { successMessage: "Vaccine records saved." },
    mutationFn: async (values) => {
      const records = vaccinesQuery.data || []
      const requests = vaccineTypes.flatMap((vaccineType) => {
        const row = values[vaccineType]
        const record = records.find((item) => item.vaccine_type === vaccineType)
        if (!record && !row.received && !row.date) return []
        const payload = {
          received: row.received,
          ...(row.date ? { date: isoFromDateInput(row.date) } : { date: null }),
        }
        return [record
          ? studentSensitiveApi.updateVaccine(studentId, record.id, payload)
          : studentSensitiveApi.createVaccine(studentId, { vaccine_type: vaccineType, ...payload })]
      })
      await Promise.all(requests)
    },
    onSuccess: () => {
      invalidateStudentRelation(queryClient, studentId, 'vaccine-records')
      setEditing(false)
    },
  })

  const startEditing = () => {
    const values = Object.fromEntries(vaccineTypes.map((vaccineType) => {
      const record = (vaccinesQuery.data || []).find((item) => item.vaccine_type === vaccineType)
      return [vaccineType, { received: record?.received ?? false, date: dateInputFromIso(record?.date) }]
    }))
    setDraft(values)
    setBaseline(values)
    setEditing(true)
  }
  const dirty = JSON.stringify(draft) !== JSON.stringify(baseline)
  const records = vaccinesQuery.data || []

  if (!canViewSensitive) {
    return (
      <PanelFrame title="Vaccine Records" icon={Syringe} isFetching={false}>
        <PanelMessage>
          Restricted. You don't have permission to view sensitive data.
        </PanelMessage>
      </PanelFrame>
    )
  }

  if (!revealed) {
    return (
      <SensitiveDataReveal
        icon={Syringe}
        title="Vaccine Records"
        onReveal={handleReveal}
      />
    )
  }

  return (
    <PanelFrame
      title="Vaccine Records"
      icon={Syringe}
      isFetching={vaccinesQuery.isFetching}
      action={
        <>
          <Button type="button" variant="ghost" onClick={() => {
            forgetReveal(studentVaccinePiiScope(studentId))
            setRevealed(false)
          }}
            size="icon" aria-label="Hide" title="Hide"
          >
            <EyeOff size={15} />
          </Button>
          {canWrite ? (
            editing ? (
              <Button type="button" variant="secondary" onClick={() => setEditing(false)}>Cancel</Button>
            ) : (
              <Button type="button" onClick={startEditing} size="icon" aria-label="Edit Vaccine Records" title="Edit Vaccine Records">
                <Plus size={15} />
              </Button>
            )
          ) : null}
        </>
      }
    >
      {editing ? (
        <VaccineForm
          draft={draft}
          isSubmitting={saveMutation.isPending}
          dirty={dirty}
          onChange={setDraft}
          onSubmit={() => saveMutation.mutate(draft)}
        />
      ) : (
        <div className="space-y-3">
          {vaccineTypes.map((vaccineType) => {
            const record = records.find((item) => item.vaccine_type === vaccineType)
            return (
            <article key={vaccineType} className="min-w-0 rounded-2xl border border-(--mws-line) bg-white p-3">
              <div className="flex items-center justify-between gap-4">
                <div className="flex min-w-0 flex-wrap items-center gap-2">
                  <h3 className="font-display text-sm font-bold text-(--mws-charcoal)">
                    {formatStatus(vaccineType)}
                  </h3>
                  <StatusBadge tone={record?.received ? 'green' : 'amber'}>
                    {record?.received ? 'Received' : 'Pending'}
                  </StatusBadge>
                </div>
                <p className="shrink-0 text-right text-xs text-(--mws-muted)">
                  <span className="block font-semibold">Date</span>
                  <span>{record?.date ? formatDate(record.date) : 'Not recorded'}</span>
                </p>
              </div>
            </article>
            )
          })}
        </div>
      )}
    </PanelFrame>
  )
}

function VaccineForm({ draft, isSubmitting, dirty, onChange, onSubmit }) {
  return (
    <form className="space-y-3" onSubmit={(event) => { event.preventDefault(); onSubmit() }} noValidate>
      {vaccineTypes.map((vaccineType) => {
        const row = draft[vaccineType] || { received: false, date: '' }
        return (
          <article key={vaccineType} className="rounded-2xl border border-(--mws-line) bg-white p-3">
            <div className="grid gap-4 sm:grid-cols-[1fr_10rem] sm:items-end">
              <label className="flex min-h-11 items-center gap-3 rounded-xl border border-(--mws-line) bg-(--mws-soft) px-3 py-2.5 text-sm text-(--mws-charcoal)">
                <input
                  type="checkbox"
                  className="h-4 w-4 accent-(--mws-burgundy)"
                  checked={row.received}
                  onChange={(event) => onChange({ ...draft, [vaccineType]: { ...row, received: event.target.checked } })}
                />
                <span className="font-medium">{formatStatus(vaccineType)}</span>
              </label>
              <div>
                <p className="mb-1.5 text-xs font-semibold text-(--mws-muted)">Date</p>
                <DateField
                  value={row.date}
                  onChange={(event) => onChange({ ...draft, [vaccineType]: { ...row, date: event.target.value } })}
                />
              </div>
            </div>
          </article>
        )
      })}
      <div className="flex justify-end gap-2 pt-1">
        <Button type="submit" loading={isSubmitting} disabled={isSubmitting || !dirty}>Save</Button>
      </div>
    </form>
  )
}
