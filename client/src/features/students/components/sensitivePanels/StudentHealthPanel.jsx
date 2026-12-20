import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { EyeOff, HeartPulse, Pencil, Plus } from "lucide-react";
import { useState } from "react";
import { Button } from "../../../../components/ui/Button.jsx";
import { useConfirm } from "../../../../components/ui/useConfirm.js";
import {
  DateField,
  Field,
  LimitedField,
  SearchableSelect,
  TextInput,
} from "../../../../components/ui/FormControls.jsx";
import { PanelMessage } from "../../../../components/ui/PanelMessage.jsx";
import { StatusBadge } from "../../../../components/ui/StatusBadge.jsx";
import { dateInputFromIso, isoFromDateInput } from "../../../../lib/form.js";
import {
  enumOptions,
  formatDate,
  formatStatus,
  statusTone,
} from "../../../../lib/format.js";
import { LIMITS } from "../../../../lib/limits.js";
import {
  forgetReveal,
  hasRecentReveal,
  rememberReveal,
} from "../../../../lib/piiRevealMemory.js";
import {
  bloodTypes,
  healthNoteStatuses,
  studentSensitiveApi,
} from "../../api/studentSensitiveApi.js";
import {
  PanelFrame,
  SensitiveDataReveal,
  SummaryCard,
} from "./panelPrimitives.jsx";

const studentHealthPiiScope = (studentId) => `student-health:${studentId}`;

const calculateBmi = (heightCm, weightKg) => {
  const height = Number(heightCm);
  const weight = Number(weightKg);
  if (
    !Number.isFinite(height) ||
    !Number.isFinite(weight) ||
    height <= 0 ||
    weight <= 0
  )
    return null;
  return Math.round((weight / (height / 100) ** 2) * 10) / 10;
};

const normalizedDateInput = (value) => dateInputFromIso(value) || "";

const safeIsoDate = (value) => {
  const normalized = normalizedDateInput(value);
  return normalized ? isoFromDateInput(normalized) : undefined;
};

export function StudentHealthPanel({ studentId, canWrite, canViewSensitive }) {
  const queryClient = useQueryClient();
  const confirm = useConfirm();
  const [revealed, setRevealed] = useState(
    () =>
      Boolean(studentId) && hasRecentReveal(studentHealthPiiScope(studentId)),
  );
  const [recordDialog, setRecordDialog] = useState(false);
  const [correctionMeasurement, setCorrectionMeasurement] = useState(null);

  async function handleReveal() {
    const confirmed = await confirm({
      title: "View health information",
      description:
        "View this student's blood type, needs-assistance flag, and health notes? This access is logged.",
      confirmLabel: "View",
    });
    if (confirmed) {
      rememberReveal(studentHealthPiiScope(studentId));
      setRevealed(true);
    }
  }

  const recordQuery = useQuery({
    queryKey: ["students", studentId, "health-record"],
    queryFn: () => studentSensitiveApi.getHealthRecord(studentId),
    enabled: Boolean(studentId) && canViewSensitive && revealed,
  });
  const measurementsQuery = useQuery({
    queryKey: ["students", studentId, "health-measurements"],
    queryFn: () => studentSensitiveApi.listHealthMeasurements(studentId),
    enabled: Boolean(studentId) && canViewSensitive && revealed,
  });
  // The notes of each kind, listed apart: what is said of the health, and what is said of the diet.
  const notesQuery = useNotes(
    studentId,
    "HEALTH_INFO",
    canViewSensitive && revealed,
  );
  const dietQuery = useNotes(
    studentId,
    "DIETARY_HABITS",
    canViewSensitive && revealed,
  );

  const saveOverviewMutation = useMutation({
    meta: { successMessage: "Health information saved." },
    mutationFn: async ({ recordPayload, measurementPayload, correctionMeasurementId, notes }) => {
      const requests = [];
      if (recordPayload) {
        await (recordQuery.data
          ? studentSensitiveApi.updateHealthRecord(studentId, recordPayload)
          : studentSensitiveApi.createHealthRecord(studentId, recordPayload));
      }
      if (measurementPayload) {
        await (correctionMeasurementId
          ? studentSensitiveApi.correctHealthMeasurement(studentId, correctionMeasurementId, measurementPayload)
          : studentSensitiveApi.createHealthMeasurement(studentId, measurementPayload));
      }
      for (const note of notes) {
        if (!note.id && !note.description.trim()) continue;
        const payload = {
          description: note.description.trim(),
          status: healthNoteStatuses.includes(note.status) ? note.status : "ACTIVE",
          ...(safeIsoDate(note.noted_date)
            ? { noted_date: safeIsoDate(note.noted_date) }
            : {}),
          ...(safeIsoDate(note.resolved_date)
            ? { resolved_date: safeIsoDate(note.resolved_date) }
            : {}),
        };
        requests.push(
          note.id
            ? studentSensitiveApi.updateHealthNote(studentId, note.id, payload)
            : studentSensitiveApi.createHealthNote(studentId, {
                category: note.category,
                ...payload,
              }),
        );
      }
      await Promise.all(requests);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: ["students", studentId, "health-record"],
      });
      queryClient.invalidateQueries({
        queryKey: ["students", studentId, "health-notes"],
      });
      queryClient.invalidateQueries({
        queryKey: ["students", studentId, "health-measurements"],
      });
      setRecordDialog(false);
      setCorrectionMeasurement(null);
    },
  });
  if (!canViewSensitive) {
    return (
      <PanelFrame
        title="Health Information"
        icon={HeartPulse}
        isFetching={false}
      >
        <PanelMessage>
          Restricted. You don't have permission to view sensitive data.
        </PanelMessage>
      </PanelFrame>
    );
  }

  if (!revealed) {
    return (
      <SensitiveDataReveal
        icon={HeartPulse}
        title="Health Information"
        onReveal={handleReveal}
      />
    );
  }

  return (
    <PanelFrame
      title="Health Information"
      icon={HeartPulse}
      isFetching={
      recordQuery.isFetching || measurementsQuery.isFetching || notesQuery.isFetching || dietQuery.isFetching
      }
      action={
        <>
          <Button
            type="button"
            variant="ghost"
            onClick={() => {
              forgetReveal(studentHealthPiiScope(studentId));
              setRevealed(false);
            }}
            size="icon"
            aria-label="Hide"
            title="Hide"
          >
            <EyeOff size={15} />
          </Button>
          {canWrite ? <Button type="button" variant="ghost" size="icon" aria-label={recordQuery.data ? "Edit Health Information" : "Add Health Information"} title={recordQuery.data ? "Edit Health Information" : "Add Health Information"} onClick={() => { setCorrectionMeasurement(null); setRecordDialog(true); }}>
            {recordQuery.data ? <Pencil size={15} /> : <Plus size={15} />}
          </Button> : null}
        </>
      }
    >
      {recordDialog ? (
        <HealthInformationForm
          healthRecord={recordQuery.data}
          latestMeasurement={measurementsQuery.data?.[0]}
          correctionMeasurement={correctionMeasurement}
          healthNotes={notesQuery.data || []}
          dietaryNotes={dietQuery.data || []}
          isSubmitting={saveOverviewMutation.isPending}
          onClose={() => { setRecordDialog(false); setCorrectionMeasurement(null); }}
          onSubmit={(payload) => saveOverviewMutation.mutate(payload)}
        />
      ) : (
        <div className="mb-4 grid gap-3 sm:grid-cols-2">
          <SummaryCard
            label="Blood Type"
            value={formatStatus(recordQuery.data?.blood_type)}
          />
          <SummaryCard
            label="Needs Assistance"
            value={recordQuery.data?.needs_assistance ? "Yes" : "No"}
            tone={recordQuery.data?.needs_assistance ? "amber" : "green"}
          />
          <SummaryCard
            label="Height"
            value={
              recordQuery.data?.height_cm != null
                ? `${recordQuery.data.height_cm} cm`
                : "Not measured"
            }
          />
          <SummaryCard
            label="Weight"
            value={
              recordQuery.data?.weight_kg != null
                ? `${recordQuery.data.weight_kg} kg`
                : "Not measured"
            }
          />
          <SummaryCard
            label="BMI"
            value={
              recordQuery.data?.bmi ??
              calculateBmi(
                recordQuery.data?.height_cm,
                recordQuery.data?.weight_kg,
              ) ??
              "Not available"
            }
          />
        </div>
      )}
      {!recordDialog ? (
        <>
          <MeasurementHistory measurements={measurementsQuery.data || []} canWrite={canWrite} onCorrect={(measurement) => { setCorrectionMeasurement(measurement); setRecordDialog(true); }} />
          <NoteList
            title="Health Info"
            notes={notesQuery.data || []}
            empty="No health notes yet."
          />
          <NoteList
            title="Dietary Habits"
            notes={dietQuery.data || []}
            empty="No dietary notes yet."
          />
        </>
      ) : null}
    </PanelFrame>
  );
}

function MeasurementHistory({ measurements, canWrite, onCorrect }) {
  return (
    <section className="mt-4 rounded-2xl border border-(--mws-line) bg-white p-4" aria-label="Measurements">
      <div className="mb-3 flex items-center justify-between gap-3">
        <div>
          <h3 className="font-display text-sm font-bold text-(--mws-charcoal)">Measurements</h3>
          <p className="mt-1 text-xs text-(--mws-muted)">{measurements.length}/{LIMITS.HEALTH_MEASUREMENTS_MAX} records</p>
        </div>
      </div>
      {measurements.length === 0 ? <p className="text-sm text-(--mws-muted)">No measurements yet. Use plus to add one.</p> : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[32rem] text-left text-sm">
            <thead className="text-xs text-(--mws-muted)"><tr><th className="pb-2 font-semibold">Date</th><th className="pb-2 font-semibold">Height</th><th className="pb-2 font-semibold">Weight</th><th className="pb-2 text-right font-semibold">BMI</th></tr></thead>
            <tbody>{measurements.map((measurement) => <tr key={measurement.id} className="border-t border-(--mws-line)"><td className="py-2">{formatDate(measurement.measured_at)}{measurement.corrects_measurement_id ? <span className="ml-2 text-xs text-(--mws-muted)">Correction</span> : null}</td><td className="py-2">{measurement.height_cm == null ? "-" : `${measurement.height_cm} cm`}</td><td className="py-2">{measurement.weight_kg == null ? "-" : `${measurement.weight_kg} kg`}</td><td className="py-2 text-right">{measurement.bmi == null ? "-" : measurement.bmi}{canWrite ? <Button type="button" variant="ghost" size="icon" aria-label="Correct Measurement" title="Correct Measurement" onClick={() => onCorrect(measurement)}><Pencil size={14} /></Button> : null}</td></tr>)}</tbody>
          </table>
        </div>
      )}
    </section>
  );
}

function useNotes(studentId, category, enabled) {
  return useQuery({
    queryKey: ["students", studentId, "health-notes", category],
    queryFn: () => studentSensitiveApi.listHealthNotes(studentId, { category }),
    enabled: Boolean(studentId) && enabled,
  });
}

function NoteList({ title, notes, empty }) {
  return (
    <section className="mt-4 space-y-3" aria-label={title}>
      <h3 className="font-display text-sm font-bold text-(--mws-charcoal)">
        {title}
      </h3>
      {notes.length === 0 ? (
        <PanelMessage>{empty}</PanelMessage>
      ) : (
        notes.map((note) => (
          <article
            key={note.id}
            className="min-w-0 rounded-2xl border border-(--mws-line) bg-white p-4"
          >
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <StatusBadge tone={statusTone(note.status)}>
                    {formatStatus(note.status)}
                  </StatusBadge>
                </div>
                <p className="mt-2 text-sm leading-6 text-(--mws-charcoal)">
                  {note.description}
                </p>
                <p className="mt-1 text-xs text-(--mws-muted)">
                  Noted {formatDate(note.noted_date)} / Resolved{" "}
                  {formatDate(note.resolved_date)}
                </p>
              </div>
            </div>
          </article>
        ))
      )}
    </section>
  );
}

// Digits with one dot and one decimal at most, so nothing but a measure can be typed.
const cleanMeasure = (raw) => {
  const [whole = "", ...rest] = raw.replace(/[^\d.]/g, "").split(".");
  return rest.length === 0
    ? whole.slice(0, 3)
    : `${whole.slice(0, 3)}.${rest.join("").slice(0, 1)}`;
};

const measureError = (text, name, min, max) => {
  if (text === "") return undefined;
  const value = Number(text);
  if (!Number.isFinite(value) || value < min || value > max)
    return `${name} is between ${min} and ${max}.`;
  return undefined;
};

function HealthInformationForm({
  healthRecord,
  latestMeasurement,
  correctionMeasurement,
  healthNotes,
  dietaryNotes,
  isSubmitting,
  onClose,
  onSubmit,
}) {
  const isCorrection = Boolean(correctionMeasurement);
  const initialMeasurement = correctionMeasurement || latestMeasurement || null;
  const defaultMeasurementDate =
    normalizedDateInput(initialMeasurement?.measured_at) ||
    new Date().toISOString().slice(0, 10);
  const [values, setValues] = useState(() => ({
    blood_type: healthRecord?.blood_type || "",
    needs_assistance: Boolean(healthRecord?.needs_assistance),
    measured_at: defaultMeasurementDate,
    height_cm: initialMeasurement?.height_cm != null ? String(initialMeasurement.height_cm) : healthRecord?.height_cm != null ? String(healthRecord.height_cm) : "",
    weight_kg: initialMeasurement?.weight_kg != null ? String(initialMeasurement.weight_kg) : healthRecord?.weight_kg != null ? String(healthRecord.weight_kg) : "",
  }));
  const initialNotes = [
    ...healthNotes.map((note) => noteToRow(note, "HEALTH_INFO")),
    ...dietaryNotes.map((note) => noteToRow(note, "DIETARY_HABITS")),
  ];
  const [notes, setNotes] = useState(initialNotes);
  const [noteTab, setNoteTab] = useState("HEALTH_INFO");
  const heightError = measureError(
    values.height_cm,
    "Height",
    LIMITS.HEIGHT_CM_MIN,
    LIMITS.HEIGHT_CM_MAX,
  );
  const weightError = measureError(
    values.weight_kg,
    "Weight",
    LIMITS.WEIGHT_KG_MIN,
    LIMITS.WEIGHT_KG_MAX,
  );
  const bmi = calculateBmi(values.height_cm, values.weight_kg);
  const recordBaseline = JSON.stringify({
    blood_type: healthRecord?.blood_type || "",
    needs_assistance: Boolean(healthRecord?.needs_assistance),
  });
  const recordDirty = !isCorrection && JSON.stringify({ blood_type: values.blood_type, needs_assistance: values.needs_assistance }) !== recordBaseline;
  const measurementBaseline = {
    measured_at: normalizedDateInput(initialMeasurement?.measured_at) || values.measured_at,
    height_cm: initialMeasurement?.height_cm != null ? String(initialMeasurement.height_cm) : healthRecord?.height_cm != null ? String(healthRecord.height_cm) : "",
    weight_kg: initialMeasurement?.weight_kg != null ? String(initialMeasurement.weight_kg) : healthRecord?.weight_kg != null ? String(healthRecord.weight_kg) : "",
  };
  const measurementDirty = values.measured_at !== measurementBaseline.measured_at || values.height_cm !== measurementBaseline.height_cm || values.weight_kg !== measurementBaseline.weight_kg;
  const hasMeasure = values.height_cm !== "" || values.weight_kg !== "";
  const hasCompleteMeasure = values.height_cm !== "" && values.weight_kg !== "";
  const measurementIncomplete = measurementDirty && !hasCompleteMeasure;
  const measurementDate = normalizedDateInput(values.measured_at) || defaultMeasurementDate;
  const measurementDateError =
    measurementDirty && !measurementDate
      ? "Measurement date is required."
      : undefined;
  const changedNotes = notes.filter((note, index) => {
    const initial = initialNotes[index];
    return initial
      ? JSON.stringify(note) !== JSON.stringify(initial)
      : Boolean(note.description.trim());
  });
  const hasInvalidNote = notes.some(
    (note) => Boolean(note.id) && !note.description.trim(),
  );
  const isDirty = isCorrection ? measurementDirty : recordDirty || changedNotes.length > 0 || measurementDirty;

  function submit(event) {
    event.preventDefault();
    if (heightError || weightError || hasInvalidNote || measurementIncomplete || measurementDateError) return;
    onSubmit({
      recordPayload: recordDirty
        ? {
            blood_type: values.blood_type || undefined,
            needs_assistance: values.needs_assistance,
          }
        : null,
      measurementPayload: measurementDirty && hasMeasure ? {
        measured_at: measurementDate,
        height_cm: values.height_cm === "" ? null : Number(values.height_cm),
        weight_kg: values.weight_kg === "" ? null : Number(values.weight_kg),
      } : null,
      correctionMeasurementId: isCorrection ? correctionMeasurement.id : null,
      notes: isCorrection ? [] : changedNotes,
    });
  }

  return (
    <form
      id="health-information-form"
      className="mb-4 rounded-2xl border border-(--mws-line) bg-(--mws-soft) p-4"
      onSubmit={submit}
      noValidate
    >
      <div className="mb-4 flex items-center justify-between gap-3">
        <h3 className="font-display text-sm font-bold text-(--mws-charcoal)">
          {isCorrection ? "Correct Measurement" : healthRecord ? "Edit Health Information" : "Add Health Information"}
        </h3>
        <span className="text-xs text-(--mws-muted)">
          BMI is calculated automatically
        </span>
      </div>
      {!isCorrection ? <div className="grid gap-4">
        <Field label="Blood Type">
          <SearchableSelect
            value={values.blood_type}
            onChange={(value) => setValues({ ...values, blood_type: value })}
            options={enumOptions(bloodTypes)}
            placeholder="Select Blood Type"
            searchPlaceholder="Search Blood Type"
          />
        </Field>
        <label className="flex min-h-11 items-center gap-3 rounded-xl border border-(--mws-line) bg-white px-3 py-2.5 text-sm text-(--mws-charcoal)">
          <input
            type="checkbox"
            className="h-4 w-4 accent-(--mws-burgundy)"
            checked={values.needs_assistance}
            onChange={(event) =>
              setValues({ ...values, needs_assistance: event.target.checked })
            }
          />
          <span className="font-medium">Needs Assistance</span>
        </label>
      </div> : null}
      <div className="mt-5 rounded-2xl border border-(--mws-line) bg-white p-4">
        <div className="mb-3">
          <h4 className="font-display text-sm font-bold text-(--mws-charcoal)">{isCorrection ? "Correct Measurement" : "Latest Measurement"}</h4>
          <p className="mt-1 text-xs text-(--mws-muted)">Saving changed height or weight creates a new measurement version.</p>
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Measurement Date" error={measurementDateError}>
            <DateField
              value={values.measured_at}
              invalid={Boolean(measurementDateError)}
              onChange={(event) => setValues({ ...values, measured_at: event.target.value })}
            />
          </Field>
          <Field label="Height (cm)" error={heightError}><TextInput inputMode="decimal" invalid={Boolean(heightError)} value={values.height_cm} placeholder="e.g. 153.5" onChange={(event) => setValues({ ...values, height_cm: cleanMeasure(event.target.value) })} /></Field>
          <Field label="Weight (kg)" error={weightError}><TextInput inputMode="decimal" invalid={Boolean(weightError)} value={values.weight_kg} placeholder="e.g. 57" onChange={(event) => setValues({ ...values, weight_kg: cleanMeasure(event.target.value) })} /></Field>
        </div>
        {measurementIncomplete ? <p className="mt-2 text-xs text-(--mws-danger)">Enter both height and weight to save a measurement version.</p> : null}
        <div className="mt-3 rounded-xl border border-(--mws-line) bg-(--mws-soft) px-3 py-2.5" aria-live="polite"><p className="text-xs font-semibold text-(--mws-muted)">BMI (Calculated)</p><p className="mt-1 text-sm font-semibold text-(--mws-charcoal)">{bmi ?? "Enter height and weight"}</p><p className="mt-1 text-xs text-(--mws-muted)">Calculated automatically from height and weight. No category is assigned.</p></div>
      </div>
      {!isCorrection ? <div className="mt-5">
        <div
          className="flex gap-1 border-b border-(--mws-line)"
          role="tablist"
          aria-label="Health note categories"
        >
          {[
            ["HEALTH_INFO", "Health Info"],
            ["DIETARY_HABITS", "Dietary Habits"],
          ].map(([category, label]) => (
            <button
              key={category}
              type="button"
              role="tab"
              aria-selected={noteTab === category}
              className={`border-b-2 px-3 py-2 text-sm font-semibold transition ${noteTab === category ? "border-(--mws-burgundy) text-(--mws-burgundy)" : "border-transparent text-(--mws-muted) hover:text-(--mws-charcoal)"}`}
              onClick={() => setNoteTab(category)}
            >
              {label}
            </button>
          ))}
        </div>
        {noteTab === "HEALTH_INFO" ? (
          <HealthNoteEditor
            title="Health Info"
            category="HEALTH_INFO"
            notes={notes.filter((note) => note.category === "HEALTH_INFO")}
            onChange={(row, next) =>
              setNotes((current) =>
                current.map((item) => (item === row ? next : item)),
              )
            }
            onAdd={() =>
              setNotes((current) => [...current, emptyNote("HEALTH_INFO")])
            }
          />
        ) : (
          <HealthNoteEditor
            title="Dietary Habits"
            category="DIETARY_HABITS"
            notes={notes.filter((note) => note.category === "DIETARY_HABITS")}
            onChange={(row, next) =>
              setNotes((current) =>
                current.map((item) => (item === row ? next : item)),
              )
            }
            onAdd={() =>
              setNotes((current) => [...current, emptyNote("DIETARY_HABITS")])
            }
          />
        )}
      </div> : null}
      <div className="mt-4 flex justify-end gap-2">
        <Button type="button" variant="secondary" onClick={onClose}>
          Cancel
        </Button>
        <Button
          type="submit"
          loading={isSubmitting}
          disabled={
            isSubmitting ||
            !isDirty ||
            Boolean(heightError || weightError || hasInvalidNote || measurementIncomplete || measurementDateError)
          }
        >
          Save
        </Button>
      </div>
    </form>
  );
}

const noteToRow = (note, category) => ({
  id: note.id,
  category,
  description: note.description || "",
  status: note.status || "ACTIVE",
  noted_date: dateInputFromIso(note.noted_date),
  resolved_date: dateInputFromIso(note.resolved_date),
});

const emptyNote = (category) => ({
  category,
  description: "",
  status: "ACTIVE",
  noted_date: new Date().toISOString().slice(0, 10),
  resolved_date: "",
});

function HealthNoteEditor({ title, category, notes, onChange, onAdd }) {
  const canAdd = notes.length < LIMITS.HEALTH_NOTES_PER_CATEGORY_MAX;
  return (
    <section
      className="mt-4 rounded-2xl border border-(--mws-line) bg-white p-4"
      aria-label={title}
    >
      <div className="mb-3 flex items-center justify-between gap-3">
        <div>
          <h4 className="font-display text-sm font-bold text-(--mws-charcoal)">
            {title}
          </h4>
          <p className="mt-1 text-xs text-(--mws-muted)">
            {notes.length}/{LIMITS.HEALTH_NOTES_PER_CATEGORY_MAX} notes
          </p>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label={`Add ${title} Note`}
          title={
            canAdd
              ? `Add ${title} Note`
              : `Maximum ${LIMITS.HEALTH_NOTES_PER_CATEGORY_MAX} notes reached`
          }
          onClick={onAdd}
          disabled={!canAdd}
        >
          <Plus size={15} />
        </Button>
      </div>
      {notes.length === 0 ? (
        <p className="text-sm text-(--mws-muted)">
          No notes yet. Use plus to add one.
        </p>
      ) : (
        <div className="space-y-4">
          {notes.map((note, index) => {
            const field = `description-${category}-${note.id || index}`;
            return (
              <div
                key={note.id || `${category}-${index}`}
                className="space-y-3 rounded-xl border border-(--mws-line) bg-(--mws-soft) p-3"
              >
                <LimitedField
                  label="Description"
                  field={field}
                  max={500}
                  as="textarea"
                  required={Boolean(note.id)}
                  values={{ [field]: note.description }}
                  errors={{
                    [field]:
                      note.id && !note.description.trim()
                        ? "Description is required."
                        : undefined,
                  }}
                  updateValue={(_, value) =>
                    onChange(note, { ...note, description: value })
                  }
                />
                <div className="grid gap-3 sm:grid-cols-3">
                  <Field label="Status">
                    <SearchableSelect
                      value={note.status}
                      onChange={(value) =>
                        onChange(note, { ...note, status: value })
                      }
                      options={enumOptions(healthNoteStatuses)}
                      placeholder="Select Status"
                      searchPlaceholder="Search Status"
                    />
                  </Field>
                  <Field label="Noted Date">
                    <DateField
                      value={note.noted_date}
                      onChange={(event) =>
                        onChange(note, {
                          ...note,
                          noted_date: event.target.value,
                        })
                      }
                    />
                  </Field>
                  <Field label="Resolved Date">
                    <DateField
                      value={note.resolved_date}
                      onChange={(event) =>
                        onChange(note, {
                          ...note,
                          resolved_date: event.target.value,
                        })
                      }
                    />
                  </Field>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
