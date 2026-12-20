import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Button } from '../../../components/ui/Button.jsx'
import { CrudDialog } from '../../../components/ui/CrudDialog.jsx'
import {
  CheckboxField,
  Field,
  NumberInput,
  SearchableSelect,
  TextInput,
} from '../../../components/ui/FormControls.jsx'
import { LIMITS } from '../../../lib/limits.js'
import { capitalizeWords, cleanPayload, trimmedOrUndefined } from '../../../lib/form.js'
import { gradesApi } from '../../academic/api/academicApi.js'
import { unitsApi } from '../api/masterDataApi.js'
import { distinctGradeUnits, isOperationalUnit } from '../utils/pcActivityUnits.js'
import { ReassignmentImpactDialog } from './ReassignmentImpactDialog.jsx'
import { REPORT_PILLARS } from '../utils/reportPillars.js'
import { religionsApi } from '../api/masterDataApi.js'

export function MasterDataDialog({
  dialog,
  resource,
  isSubmitting,
  onClose,
  onSubmit,
}) {
  const [values, setValues] = useState(() => ({
    name: dialog.record?.name || '',
    parentUnitId: dialog.record?.parent_id || '',
    pillar: dialog.record?.pillar || '',
    sortOrder: dialog.record?.sort_order != null ? String(dialog.record.sort_order) : '0',
    isActive: dialog.record?.is_active !== false,
    isReligionSubject: Boolean(dialog.record?.is_religion_subject),
    religionCoverageMode: dialog.record?.religion_coverage_mode || 'ALL',
    religionCodes: dialog.record?.religion_codes || [],
    flagValues: (resource.flags ?? []).reduce(
      (acc, flag) => ({
        ...acc,
        [flag.field]: Boolean(dialog.record?.[flag.field]),
      }),
      {},
    ),
    unitIds: resource.unitScope
      ? (dialog.record?.units || []).map((unit) => unit.id)
      : [],
    // Empty scope is stored as "all units"; new records must pick explicitly.
    allUnits: dialog.mode !== 'create' && !(dialog.record?.units || []).length,
    capacityScope: dialog.record?.capacity_scope || '',
    maxActiveHolders: dialog.record?.max_active_holders
      ? String(dialog.record.max_active_holders)
      : '',
  }))

  // Teaching roles only exist in units that have grades, so the other units
  // are disabled while the teaching flag is on.
  const isTeachingFlag = Boolean(
    values.flagValues.is_teaching_position || values.flagValues.is_teaching_role,
  )
  const unitsQuery = useQuery({
    queryKey: ['master-data-units-for-select'],
    queryFn: () => unitsApi.list({ size: 100 }),
    enabled: Boolean(resource.unitScope || resource.unitHierarchy) && !resource.academicUnitsOnly,
  })
  const gradeUnitsQuery = useQuery({
    queryKey: ['master-data', 'grades', 'all'],
    queryFn: () => gradesApi.list({ page: 1, size: 100 }),
    enabled: Boolean(resource.academicUnitsOnly || isTeachingFlag),
  })
  const religionsQuery = useQuery({
    queryKey: ['master-data', 'religions', 'active'],
    queryFn: () => religionsApi.list({ size: 100 }),
    enabled: Boolean(resource.religionSubject),
  })
  const religionOptions = (religionsQuery.data?.data || []).filter((religion) => religion.is_active || values.religionCodes.includes(religion.code)).map((religion) => ({ value: religion.code, label: religion.name }))
  const unitOptions = (
    resource.academicUnitsOnly
      ? distinctGradeUnits(gradeUnitsQuery.data?.data || [])
      : (unitsQuery.data?.data || []).filter(isOperationalUnit)
  ).map((unit) => ({
    value: unit.id,
    label: unit.name,
  }))
  const hierarchyUnits = unitsQuery.data?.data || []
  const blockedParentIds = new Set()
  if (resource.unitHierarchy && dialog.record?.id) {
    blockedParentIds.add(dialog.record.id)
    let changed = true
    while (changed) {
      changed = false
      for (const unit of hierarchyUnits) {
        if (unit.parent_id && blockedParentIds.has(unit.parent_id) && !blockedParentIds.has(unit.id)) {
          blockedParentIds.add(unit.id)
          changed = true
        }
      }
    }
  }
  const parentUnitOptions = hierarchyUnits
    .filter((unit) => !blockedParentIds.has(unit.id))
    .map((unit) => ({ value: unit.id, label: unit.name }))
  const academicUnitIds = new Set(
    distinctGradeUnits(gradeUnitsQuery.data?.data || []).map((unit) => unit.id),
  )
  const isUnitDisabled = (unitId) =>
    isTeachingFlag && gradeUnitsQuery.isSuccess && !academicUnitIds.has(unitId)

  // "All units" and every selectable unit being checked are the same thing.
  const selectableUnitIds = unitOptions
    .map((option) => option.value)
    .filter((id) => !isUnitDisabled(id))
  const isUnitChecked = (unitId) =>
    !isUnitDisabled(unitId) &&
    (values.allUnits || values.unitIds.includes(unitId))
  const allUnitsChecked =
    values.allUnits ||
    (selectableUnitIds.length > 0 &&
      selectableUnitIds.every((id) => values.unitIds.includes(id)))

  function toggleUnit(unitId) {
    setValues((current) => {
      const currentIds = current.allUnits
        ? selectableUnitIds
        : current.unitIds
      const nextIds = currentIds.includes(unitId)
        ? currentIds.filter((id) => id !== unitId)
        : [...currentIds, unitId]
      const isEverything =
        selectableUnitIds.length > 0 &&
        selectableUnitIds.every((id) => nextIds.includes(id))
      return {
        ...current,
        allUnits: isEverything,
        unitIds: isEverything ? [] : nextIds,
      }
    })
  }
  function toggleAllUnits(checked) {
    setValues((current) => ({
      ...current,
      allUnits: checked,
      unitIds: [],
    }))
  }
  const [hasAttemptedSubmit, setHasAttemptedSubmit] = useState(false)
  const [isCheckingImpact, setIsCheckingImpact] = useState(false)
  const [showImpactDialog, setShowImpactDialog] = useState(false)
  const nameError =
    hasAttemptedSubmit && !values.name.trim()
      ? `${resource.singular} name is required.`
      : undefined
  const missing = []
  if (!values.name.trim()) missing.push(`${resource.singular} name is required.`)
  if (resource.unitScope && !values.allUnits && values.unitIds.length === 0) {
    missing.push(
      `Select ${isTeachingFlag ? 'All Academic Units' : 'All Units'} or at least one unit.`,
    )
  }
  if (
    resource.positionCapacity &&
    values.capacityScope &&
    !(Number.isInteger(Number(values.maxActiveHolders)) && Number(values.maxActiveHolders) >= 1)
  ) {
    missing.push('Maximum active holders must be at least 1.')
  }
  if (
    resource.positionCapacity &&
    values.capacityScope &&
    Number(values.maxActiveHolders) > LIMITS.JOB_POSITION_HOLDERS_MAX
  ) {
    missing.push(`Maximum active holders can be at most ${LIMITS.JOB_POSITION_HOLDERS_MAX}.`)
  }
  if (resource.religionSubject && values.isReligionSubject && values.religionCoverageMode === 'SELECTED' && values.religionCodes.length === 0) {
    missing.push('Select at least one religion.')
  }
  if (resource.religionMaster && (!Number.isInteger(Number(values.sortOrder)) || Number(values.sortOrder) < 0 || Number(values.sortOrder) > LIMITS.RELIGION_SORT_ORDER_MAX)) {
    missing.push(`Sort order must be between 0 and ${LIMITS.RELIGION_SORT_ORDER_MAX}.`)
  }
  const title =
    dialog.mode === 'create'
      ? `New ${resource.singular}`
      : `Edit ${resource.singular}`

  async function handleSubmit(event) {
    event.preventDefault()
    setHasAttemptedSubmit(true)
    if (!values.name.trim()) return
    if (missing.length > 0) return
    const payload = cleanPayload({
      name: trimmedOrUndefined(values.name),
      ...(resource.unitHierarchy ? { parent_id: values.parentUnitId || null } : {}),
      ...(resource.pillar ? { pillar: values.pillar || null } : {}),
      ...(resource.religionSubject
        ? {
            is_religion_subject: values.isReligionSubject,
            religion_coverage_mode: values.isReligionSubject ? values.religionCoverageMode : 'ALL',
            religion_codes: values.isReligionSubject && values.religionCoverageMode === 'SELECTED' ? values.religionCodes : [],
          }
        : {}),
      ...(resource.religionMaster
        ? { sort_order: Number(values.sortOrder), ...(dialog.mode === 'edit' ? { is_active: values.isActive } : {}) }
        : {}),
      ...values.flagValues,
      ...(resource.unitScope
        ? { unit_ids: values.allUnits ? [] : values.unitIds }
        : {}),
      ...(resource.positionCapacity
        ? {
            capacity_scope: values.capacityScope || null,
            max_active_holders: values.capacityScope
              ? Number(values.maxActiveHolders)
              : null,
          }
        : {}),
    })

    if (resource.unitScope && dialog.mode === 'edit' && values.unitIds.length > 0) {
      setIsCheckingImpact(true)
      try {
        const preview = await resource.api.previewReassignmentImpact(
          dialog.record.id,
          values.unitIds,
          { page: 1, size: 1 },
        )
        if ((preview.paging?.total_item || 0) > 0) {
          setShowImpactDialog(true)
          return
        }
      } finally {
        setIsCheckingImpact(false)
      }
    }

    onSubmit(payload)
  }

  return (
    <CrudDialog
      title={title}
      description={resource.description}
      onClose={onClose}
      footer={
        <>
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button
            type="submit"
            form="master-data-form"
            disabled={isSubmitting || isCheckingImpact || missing.length > 0}
            title={missing.length > 0 ? missing.join(' ') : undefined}
            loading={isSubmitting || isCheckingImpact}
          >
            Save
          </Button>
        </>
      }
    >
      <form id="master-data-form" className="space-y-4" onSubmit={handleSubmit} noValidate>
        <Field
          label={`${resource.singular} Name`}
          error={nameError}
          hint={`${values.name.length}/${LIMITS.MASTER_NAME_MAX}`}
        >
          <TextInput
            invalid={Boolean(nameError)}
            maxLength={LIMITS.MASTER_NAME_MAX}
            value={values.name}
            placeholder={`Enter ${resource.singular.toLowerCase()} name`}
            onChange={(event) =>
              setValues((current) => ({
                ...current,
                name: capitalizeWords(event.target.value),
              }))
            }
          />
        </Field>

        {resource.pillar ? (
          <Field
            label="Pillar"
            hint="The part of the philosophy of the school this subject is under in the Mid Semester report. Leave empty to keep it out of that report."
          >
            <SearchableSelect
              value={values.pillar}
              onChange={(pillar) => setValues((current) => ({ ...current, pillar }))}
              options={[{ value: '', label: 'Not placed' }, ...REPORT_PILLARS]}
              placeholder="Select Pillar"
              searchableThreshold={12}
            />
          </Field>
        ) : null}

        {resource.religionSubject ? (
          <>
            <CheckboxField
              checked={values.isReligionSubject}
              label="Religion Subject"
              description="Use this subject to write separate learning objectives for students by religion."
              onChange={(event) =>
                setValues((current) => ({
                  ...current,
                  isReligionSubject: event.target.checked,
                  religionCoverageMode: event.target.checked ? current.religionCoverageMode : 'ALL',
                  religionCodes: event.target.checked ? current.religionCodes : [],
                }))
              }
            />
            {values.isReligionSubject ? (
              <Field
                label="Religion Coverage"
                hint="All Religions includes every active religion represented by students. Selected Religions limits this subject to the checked values."
              >
                <SearchableSelect
                  value={values.religionCoverageMode}
                  onChange={(religionCoverageMode) =>
                    setValues((current) => ({ ...current, religionCoverageMode, religionCodes: religionCoverageMode === 'ALL' ? [] : current.religionCodes }))
                  }
                  options={[
                    { value: 'ALL', label: 'All Religions' },
                    { value: 'SELECTED', label: 'Selected Religions' },
                  ]}
                  searchableThreshold={99}
                />
                {values.religionCoverageMode === 'SELECTED' ? (
                  <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
                    {religionOptions.map((option) => (
                      <CheckboxField
                        key={option.value}
                        checked={values.religionCodes.includes(option.value)}
                        label={option.label}
                        onChange={(event) =>
                          setValues((current) => ({
                            ...current,
                            religionCodes: event.target.checked
                              ? [...new Set([...current.religionCodes, option.value])]
                              : current.religionCodes.filter((code) => code !== option.value),
                          }))
                        }
                      />
                    ))}
                  </div>
                ) : null}
              </Field>
            ) : null}
          </>
        ) : null}

        {resource.religionMaster ? (
          <>
            <Field label="Sort Order" hint={`Lower numbers appear first. Up to ${LIMITS.RELIGION_SORT_ORDER_MAX}.`}>
              <NumberInput
                min={0}
                max={LIMITS.RELIGION_SORT_ORDER_MAX}
                value={values.sortOrder}
                onChange={(sortOrder) => setValues((current) => ({ ...current, sortOrder }))}
              />
            </Field>
            {dialog.mode === 'edit' ? (
              <CheckboxField
                checked={values.isActive}
                label="Active"
                description="Inactive religions cannot be selected for new students or Religion Subject coverage."
                onChange={(event) => setValues((current) => ({ ...current, isActive: event.target.checked }))}
              />
            ) : null}
          </>
        ) : null}

        {resource.unitHierarchy ? (
          <Field
            label="Parent Unit"
            hint="Leave empty for a top-level Unit. A parent Manager can cover its child Units."
          >
            <SearchableSelect
              value={values.parentUnitId}
              onChange={(parentUnitId) => setValues((current) => ({ ...current, parentUnitId }))}
              options={[{ value: '', label: 'No parent (top level)' }, ...parentUnitOptions]}
              searchableThreshold={6}
            />
          </Field>
        ) : null}

        {(resource.flags ?? []).map((flag) => (
          <CheckboxField
            key={flag.field}
            checked={values.flagValues[flag.field]}
            label={flag.checkboxLabel}
            description={flag.checkboxDescription}
            onChange={(event) =>
              setValues((current) => ({
                ...current,
                flagValues: {
                  ...current.flagValues,
                  [flag.field]: event.target.checked,
                },
                unitIds:
                  (flag.field === 'is_teaching_position' ||
                    flag.field === 'is_teaching_role') &&
                  event.target.checked &&
                  gradeUnitsQuery.isSuccess
                    ? current.unitIds.filter((id) => academicUnitIds.has(id))
                    : current.unitIds,
              }))
            }
          />
        ))}

        {resource.unitScope ? (
          <Field
            label="Units"
            hint={
              (isTeachingFlag
                ? 'Teaching roles only apply to units that have grades, so the other units are disabled. '
                : '') +
              (resource.unitScopeHint ||
                'Check All Units if this applies everywhere, or pick only the units it is scoped to (e.g. Head of CARE -> CARE).')
            }
          >
            <div className="space-y-2">
              <CheckboxField
                checked={allUnitsChecked}
                label={isTeachingFlag ? 'All Academic Units' : 'All Units'}
                onChange={(event) => toggleAllUnits(event.target.checked)}
              />
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {unitOptions.map((option) => (
                  <CheckboxField
                    key={option.value}
                    checked={isUnitChecked(option.value)}
                    disabled={isUnitDisabled(option.value)}
                    className={
                      isUnitDisabled(option.value)
                        ? 'cursor-not-allowed opacity-50 hover:border-(--mws-line)'
                        : undefined
                    }
                    label={option.label}
                    onChange={() => toggleUnit(option.value)}
                  />
                ))}
              </div>
            </div>
          </Field>
        ) : null}

        {resource.positionCapacity ? (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field
              label="Active Holder Limit"
              hint="Leave unlimited for positions without a headcount cap."
            >
              <SearchableSelect
                value={values.capacityScope}
                onChange={(capacityScope) =>
                  setValues((current) => ({
                    ...current,
                    capacityScope,
                    maxActiveHolders: capacityScope
                      ? current.maxActiveHolders || '1'
                      : '',
                  }))
                }
                options={[
                  { value: '', label: 'Unlimited' },
                  { value: 'PER_UNIT', label: 'Per Unit' },
                  { value: 'GLOBAL', label: 'Global' },
                ]}
                searchableThreshold={99}
              />
            </Field>
            {values.capacityScope ? (
              <Field
                label="Maximum Active Holders"
                hint={
                  (values.capacityScope === 'PER_UNIT'
                    ? 'Applied separately in each unit.'
                    : 'Applied across all units combined.') + ` Up to ${LIMITS.JOB_POSITION_HOLDERS_MAX}.`
                }
              >
                <NumberInput
                  min={1}
                  max={LIMITS.JOB_POSITION_HOLDERS_MAX}
                  value={values.maxActiveHolders}
                  onChange={(maxActiveHolders) =>
                    setValues((current) => ({ ...current, maxActiveHolders }))
                  }
                />
              </Field>
            ) : null}
          </div>
        ) : null}
      </form>

      {showImpactDialog ? (
        <ReassignmentImpactDialog
          resource={resource}
          record={dialog.record}
          unitIds={values.unitIds}
          onClose={() => setShowImpactDialog(false)}
        />
      ) : null}
    </CrudDialog>
  )
}
