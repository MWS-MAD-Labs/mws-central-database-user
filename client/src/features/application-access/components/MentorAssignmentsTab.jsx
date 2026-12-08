import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, History, Plus, Search, UserRound, Users } from "lucide-react";
import { useMemo, useState } from "react";
import { Button } from "../../../components/ui/Button.jsx";
import { CrudDialog } from "../../../components/ui/CrudDialog.jsx";
import { TextInput } from "../../../components/ui/FormControls.jsx";
import { PanelMessage } from "../../../components/ui/PanelMessage.jsx";
import { formatDate } from "../../../lib/format.js";
import { showErrorToast, showSuccessToast } from "../../../lib/toast.js";
import { applicationAccessApi } from "../api/applicationAccessApi.js";

function canUseApplication(person) {
  return person.own_access ? person.own_access.is_active : Boolean(person.inherited_role);
}

async function allStaff(applicationId) {
  const rows = [];
  let page = 1;
  while (true) {
    const response = await applicationAccessApi.listCandidates({ application_id: applicationId, coverage: "ANY", page, size: 100 });
    rows.push(...(response.data || []).filter((person) => (!person.kind || person.kind === "EMPLOYEE") && canUseApplication(person)));
    if (page >= (response.paging?.total_page || 1)) break;
    page += 1;
  }
  return rows.sort((left, right) => (left.full_name || "").localeCompare(right.full_name || ""));
}

function matches(person, needle) {
  return !needle || [person.full_name, person.email, person.unit].some(
    (value) => typeof value === "string" && value.toLowerCase().includes(needle),
  );
}

function SearchBox({ value, onChange, placeholder }) {
  return (
    <div className="relative">
      <Search size={16} className="pointer-events-none absolute left-3 top-2.5 text-(--mws-muted)" />
      <TextInput value={value} onChange={(event) => onChange(event.target.value)} placeholder={placeholder} className="pl-9" />
    </div>
  );
}

function PersonPicker({ people, selected, onToggle, multiple, note }) {
  return (
    <div role={multiple ? "group" : "radiogroup"} className="mws-scrollbar max-h-[400px] divide-y divide-(--mws-line) overflow-y-auto rounded-xl border border-(--mws-line)">
      {people.length ? people.map((person) => {
        const checked = selected.has(person.person_id);
        const extra = note?.(person);
        return (
          <button key={person.person_id} type="button" role={multiple ? "checkbox" : "radio"} aria-checked={checked} onClick={() => onToggle(person.person_id)}
            className="flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-(--mws-soft) focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-(--mws-burgundy)"
          >
            <span className={`flex h-5 w-5 shrink-0 items-center justify-center border ${multiple ? "rounded" : "rounded-full"} ${checked ? "border-(--mws-burgundy) bg-(--mws-burgundy) text-white" : "border-(--mws-line) bg-white"}`}>
              {checked ? <Check size={13} /> : null}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-semibold text-(--mws-charcoal)">{person.full_name}</span>
              <span className="block truncate text-xs text-(--mws-muted)">{person.unit || person.email}</span>
            </span>
            {extra ? <span className="shrink-0 text-xs text-amber-700">{extra}</span> : null}
          </button>
        );
      }) : <p className="p-8 text-center text-sm text-(--mws-muted)">No staff found.</p>}
    </div>
  );
}

export function MentorAssignmentsTab({ applicationId, retired }) {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const [picking, setPicking] = useState(false);
  const [pickedMentor, setPickedMentor] = useState(null);
  const [editing, setEditing] = useState(null);
  const [selected, setSelected] = useState(new Set());
  const [dialogSearch, setDialogSearch] = useState("");
  const [showHistory, setShowHistory] = useState(false);

  const assignmentsQuery = useQuery({
    queryKey: ["application-access", applicationId, "mentor-assignments"],
    queryFn: () => applicationAccessApi.getMentorAssignments(applicationId),
  });
  const staffQuery = useQuery({
    queryKey: ["application-access", applicationId, "mentor-candidates"],
    queryFn: () => allStaff(applicationId),
  });
  const historyQuery = useQuery({
    queryKey: ["application-access", applicationId, "mentor-history"],
    queryFn: () => applicationAccessApi.getMentorAssignmentHistory(applicationId),
    enabled: showHistory,
  });

  const assignments = useMemo(() => assignmentsQuery.data?.assignments || [], [assignmentsQuery.data]);
  const staff = useMemo(() => staffQuery.data || [], [staffQuery.data]);

  // One row per mentor, with the mentees they currently hold.
  const mentors = useMemo(() => {
    const byId = new Map();
    for (const row of assignments) {
      const entry = byId.get(row.mentor.person_id) || { ...row.mentor, mentees: [] };
      entry.mentees.push({ ...row.mentee, effective: row.effective });
      byId.set(row.mentor.person_id, entry);
    }
    const needle = search.trim().toLowerCase();
    return [...byId.values()]
      .filter((mentor) => !needle || [mentor, ...mentor.mentees].some((person) =>
        [person.full_name, person.email, person.unit?.name].some((value) => value?.toLowerCase().includes(needle))))
      .sort((left, right) => left.full_name.localeCompare(right.full_name));
  }, [assignments, search]);

  const mentorOf = useMemo(() => new Map(assignments.map((row) => [row.mentee.person_id, row.mentor])), [assignments]);

  const saveMutation = useMutation({
    mutationFn: ({ mentorId, menteeIds }) => applicationAccessApi.setMentorMentees(applicationId, mentorId, menteeIds),
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: ["application-access", applicationId, "mentor-assignments"] });
      queryClient.invalidateQueries({ queryKey: ["application-access", applicationId, "mentor-history"] });
      showSuccessToast(variables.menteeIds.length ? "Mentored staff saved." : "Mentor removed.");
      setEditing(null);
    },
    onError: (error) => showErrorToast(error, "Could not save mentored staff."),
  });

  if (assignmentsQuery.isLoading || staffQuery.isLoading) return <PanelMessage>Loading mentors…</PanelMessage>;
  if (assignmentsQuery.isError || staffQuery.isError) {
    return <PanelMessage tone="error">Mentors could not be loaded. Refresh the page and try again.</PanelMessage>;
  }

  function openMentees(mentor) {
    const current = assignments.filter((row) => row.mentor.person_id === mentor.person_id).map((row) => row.mentee.person_id);
    setSelected(new Set(current));
    setDialogSearch("");
    setEditing(mentor);
  }

  const needle = dialogSearch.trim().toLowerCase();

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="font-display text-xl font-bold text-(--mws-charcoal)">Mentors</h2>
          <p className="mt-1 text-sm text-(--mws-muted)">
            1. Add a mentor. 2. Choose the staff they mentor. Each staff member can have only one mentor.
          </p>
        </div>
        <div className="flex gap-2">
          <Button type="button" variant="secondary" onClick={() => setShowHistory(true)}>
            <History size={16} />
            History
          </Button>
          {!retired ? (
            <Button type="button" onClick={() => { setPickedMentor(null); setDialogSearch(""); setPicking(true); }}>
              <Plus size={16} />
              Add Mentor
            </Button>
          ) : null}
        </div>
      </div>

      <section className="overflow-hidden rounded-2xl border border-(--mws-line) bg-white">
        <div className="border-b border-(--mws-line) p-4 sm:max-w-sm">
          <SearchBox value={search} onChange={setSearch} placeholder="Search mentor or staff" />
        </div>
        {mentors.length ? (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-(--mws-soft) text-left text-xs font-semibold text-(--mws-muted)">
                <tr>
                  <th className="px-4 py-3">Mentor</th>
                  <th className="px-4 py-3">Mentored Staff</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-(--mws-line)">
                {mentors.map((mentor) => (
                  <tr key={mentor.person_id} className="align-top">
                    <td className="px-4 py-3">
                      <p className="font-semibold text-(--mws-charcoal)">{mentor.full_name}</p>
                      <p className="text-xs text-(--mws-muted)">{mentor.unit?.name || mentor.email}</p>
                      {!mentor.is_active ? <p className="text-xs font-medium text-amber-700">No longer active</p> : null}
                    </td>
                    <td className="px-4 py-3">
                      <p className="mb-1 text-xs text-(--mws-muted)">{mentor.mentees.length} people</p>
                      <div className="flex flex-wrap gap-1.5">
                        {mentor.mentees.map((mentee) => (
                          <span key={mentee.person_id} title={mentee.unit?.name || ""}
                            className={`rounded-full px-2.5 py-1 text-xs ${mentee.effective ? "bg-(--mws-soft) text-(--mws-charcoal)" : "bg-amber-50 text-amber-700"}`}
                          >
                            {mentee.full_name}{mentee.is_active ? "" : " (inactive)"}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right">
                      {!retired ? (
                        <div className="flex justify-end gap-2">
                          <Button type="button" size="sm" variant="secondary" onClick={() => openMentees(mentor)}>Edit Staff</Button>
                          <Button type="button" size="sm" variant="secondary"
                            onClick={() => {
                              if (window.confirm(`Remove ${mentor.full_name} as mentor? Their ${mentor.mentees.length} staff will have no mentor. History is kept.`)) {
                                saveMutation.mutate({ mentorId: mentor.person_id, menteeIds: [] });
                              }
                            }}
                          >
                            Remove
                          </Button>
                        </div>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="px-6 py-12 text-center">
            <Users size={32} className="mx-auto text-(--mws-muted)" />
            <p className="mt-3 font-semibold text-(--mws-charcoal)">{search ? "No mentor matches this search." : "No mentors yet"}</p>
            {!search ? <p className="mt-1 text-sm text-(--mws-muted)">Click Add Mentor to start.</p> : null}
          </div>
        )}
      </section>

      {picking ? (
        <CrudDialog
          title="Add Mentor"
          description="Step 1 of 2: choose who will be the mentor."
          onClose={() => setPicking(false)}
          footer={(
            <>
              <Button type="button" variant="secondary" onClick={() => setPicking(false)}>Cancel</Button>
              <Button type="button" disabled={!pickedMentor} onClick={() => {
                const mentor = staff.find((person) => person.person_id === pickedMentor);
                setPicking(false);
                openMentees({ person_id: mentor.person_id, full_name: mentor.full_name });
              }}>
                Next: Choose Staff
              </Button>
            </>
          )}
        >
          <div className="space-y-3">
            <SearchBox value={dialogSearch} onChange={setDialogSearch} placeholder="Search name or unit" />
            <PersonPicker
              people={staff.filter((person) => matches(person, needle))}
              selected={new Set(pickedMentor ? [pickedMentor] : [])}
              onToggle={setPickedMentor}
              note={(person) => (mentors.some((mentor) => mentor.person_id === person.person_id) ? "Already a mentor" : null)}
            />
          </div>
        </CrudDialog>
      ) : null}

      {editing ? (
        <CrudDialog
          title={`Staff mentored by ${editing.full_name}`}
          description="Tick the staff this mentor will guide. Someone who already has another mentor will move to this mentor."
          onClose={() => setEditing(null)}
          footer={(
            <>
              <span className="mr-auto self-center text-sm tabular-nums text-(--mws-muted)">{selected.size} selected</span>
              <Button type="button" variant="secondary" onClick={() => setEditing(null)}>Cancel</Button>
              <Button type="button" loading={saveMutation.isPending}
                onClick={() => saveMutation.mutate({ mentorId: editing.person_id, menteeIds: [...selected] })}
              >
                Save
              </Button>
            </>
          )}
        >
          <div className="space-y-3">
            <SearchBox value={dialogSearch} onChange={setDialogSearch} placeholder="Search name or unit" />
            <PersonPicker
              multiple
              people={staff.filter((person) => person.person_id !== editing.person_id && matches(person, needle))}
              selected={selected}
              onToggle={(id) => setSelected((current) => {
                const next = new Set(current);
                if (next.has(id)) next.delete(id);
                else next.add(id);
                return next;
              })}
              note={(person) => {
                const other = mentorOf.get(person.person_id);
                return other && other.person_id !== editing.person_id ? `Mentor: ${other.full_name}` : null;
              }}
            />
          </div>
        </CrudDialog>
      ) : null}

      {showHistory ? (
        <CrudDialog title="Mentor History" description="Every assignment, newest first." onClose={() => setShowHistory(false)}
          footer={<Button type="button" variant="secondary" onClick={() => setShowHistory(false)}>Close</Button>}
        >
          {historyQuery.isLoading ? <PanelMessage>Loading history…</PanelMessage> : historyQuery.isError ? (
            <PanelMessage tone="error">History could not be loaded.</PanelMessage>
          ) : historyQuery.data?.length ? (
            <div className="mws-scrollbar max-h-[420px] divide-y divide-(--mws-line) overflow-y-auto rounded-xl border border-(--mws-line)">
              {historyQuery.data.map((row) => (
                <div key={row.id} className="flex items-center gap-3 px-4 py-3 text-sm">
                  <UserRound size={16} className="shrink-0 text-(--mws-muted)" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-(--mws-charcoal)">
                      <span className="font-semibold">{row.mentee.full_name}</span> → {row.mentor.full_name}
                    </p>
                    <p className="text-xs text-(--mws-muted)">{formatDate(row.started_at)} – {row.ended_at ? formatDate(row.ended_at) : "now"}</p>
                  </div>
                  {!row.ended_at ? <span className="text-xs font-medium text-green-700">Active</span> : null}
                </div>
              ))}
            </div>
          ) : <p className="text-sm text-(--mws-muted)">No history yet.</p>}
        </CrudDialog>
      ) : null}
    </div>
  );
}
