import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Layers3, Plus } from "lucide-react";
import { useState } from "react";
import { Button } from "../../../components/ui/Button.jsx";
import { useConfirm } from "../../../components/ui/useConfirm.js";
import { PageHint } from "../../../components/ui/PageHint.jsx";
import { PaginationBar } from "../../../components/ui/PaginationBar.jsx";
import { formatDate } from "../../../lib/format.js";
import { useAuth } from "../../auth/hooks/useAuth.js";
import { HeaderCell } from "../../master-data/components/HeaderCell.jsx";
import { LoadingRows } from "../../master-data/components/LoadingRows.jsx";
import { PanelFrame } from "../../master-data/components/PanelFrame.jsx";
import { RowActions } from "../../master-data/components/RowActions.jsx";
import { SearchBox } from "../../master-data/components/SearchBox.jsx";
import { defaultPaging } from "../../master-data/utils/params.js";
import { gradesApi } from "../api/academicApi.js";
import { GradeDialog } from "./GradeDialog.jsx";
import { GradeSubjectsDialog } from "./GradeSubjectsDialog.jsx";
import { subjectsApi } from "../../master-data/api/masterDataApi.js";
import { ListPopover } from "../../../components/ui/ListPopover.jsx";
import { FilterResetButton } from "../../../components/ui/FilterResetButton.jsx";

export function GradesPanel() {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const confirm = useConfirm();
  const [params, setParams] = useState({
    page: 1,
    size: 10,
    search: "",
    sort_by: "level",
    sort_order: "asc",
  });
  const [dialog, setDialog] = useState(null);

  const gradesQuery = useQuery({
    queryKey: ["grades", params],
    queryFn: () => gradesApi.list(params),
  });

  // Names of the subjects, to show a grade's subjects by name from the ids it carries.
  const subjectsQuery = useQuery({
    queryKey: ["subjects", "options"],
    queryFn: () => subjectsApi.list({ size: 100 }),
    staleTime: 60_000,
  });
  const subjectNames = new Map((subjectsQuery.data?.data ?? []).map((subject) => [subject.id, subject.name]));

  const subjectsMutation = useMutation({
    meta: { successMessage: "Grade subjects updated." },
    mutationFn: ({ id, subjectIds }) => gradesApi.setSubjects(id, subjectIds),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["grades"] });
      setDialog(null);
    },
  });

  const createMutation = useMutation({
    meta: { successMessage: "Grade created." },
    mutationFn: gradesApi.create,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["grades"] });
      queryClient.invalidateQueries({ queryKey: ["student-form-options"] });
      setDialog(null);
    },
  });

  const updateMutation = useMutation({
    meta: { successMessage: "Grade updated." },
    mutationFn: ({ id, payload }) => gradesApi.update(id, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["grades"] });
      queryClient.invalidateQueries({ queryKey: ["student-form-options"] });
      setDialog(null);
    },
  });

  const deleteMutation = useMutation({
    meta: { successMessage: "Grade deleted." },
    mutationFn: gradesApi.remove,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["grades"] });
      queryClient.invalidateQueries({ queryKey: ["student-form-options"] });
    },
  });

  const canWrite = user?.role === "SUPER_ADMIN";
  const paging = gradesQuery.data?.paging || defaultPaging(params);

  function updateParams(patch) {
    setParams((current) => ({ ...current, ...patch }));
  }

  function resetPageAndUpdate(patch) {
    updateParams({ ...patch, page: 1 });
  }

  async function handleDelete(grade) {
    if (
      await confirm({
        title: "Delete grade",
        description: `"${grade.name}" will be deleted.`,
        confirmLabel: "Delete",
        tone: "danger",
      })
    ) {
      deleteMutation.mutate(grade.id);
    }
  }

  return (
    <PanelFrame
      title="Grades"
      icon={Layers3}
      isFetching={gradesQuery.isFetching}
      action={
        <Button
          type="button"
          disabled={!canWrite}
          onClick={() => setDialog({ mode: "create" })}
          size="icon" aria-label="New Grade" title="New Grade"
        >
          <Plus size={16} />
        </Button>
      }
      toolbar={
        <>
          <SearchBox
            value={params.search}
            placeholder="Search Grades"
            onChange={(value) => resetPageAndUpdate({ search: value })}
          />
          <FilterResetButton
            visible={Boolean(params.search)}
            onReset={() => resetPageAndUpdate({ search: "" })}
          />
        </>
      }
      error={gradesQuery.error || deleteMutation.error}
    >
      <table className="w-full min-w-[560px] text-left text-sm">
        <thead className="bg-(--mws-soft) font-display text-xs font-bold text-(--mws-muted)">
          <tr>
            <HeaderCell
              label="Name"
              column="name"
              params={params}
              onSort={resetPageAndUpdate}
            />
            <HeaderCell
              label="Level"
              column="level"
              params={params}
              onSort={resetPageAndUpdate}
            />
            <th className="px-4 py-3">Typical Age</th>
            <th className="px-4 py-3">Subjects</th>
            <HeaderCell
              label="Created"
              column="created_at"
              params={params}
              onSort={resetPageAndUpdate}
            />
            <th className="px-4 py-3" />
          </tr>
        </thead>
        <tbody>
          <LoadingRows
            isLoading={gradesQuery.isLoading}
            isEmpty={(gradesQuery.data?.data || []).length === 0}
            colSpan={6}
            label="grades"
          />
          {!gradesQuery.isLoading
            ? (gradesQuery.data?.data || []).map((grade) => (
                <tr
                  key={grade.id}
                  className="border-t border-(--mws-line) bg-white hover:bg-(--mws-soft)"
                >
                  <td className="px-4 py-3 font-semibold text-(--mws-charcoal)">
                    {grade.name}
                  </td>
                  <td className="px-4 py-3">{grade.level}</td>
                  <td className="px-4 py-3 text-(--mws-muted)">
                    {grade.typical_age ?? '-'}
                  </td>
                  <td className="px-4 py-3">
                    {(grade.subject_ids ?? []).length === 0 ? (
                      <span className="text-(--mws-muted)">-</span>
                    ) : (
                      <ListPopover
                        label={`${grade.subject_ids.length} Subjects`}
                        count={grade.subject_ids.length}
                        dialogLabel={`Subjects of ${grade.name}`}
                        icon={false}
                        mono={false}
                        groups={[{ items: grade.subject_ids.map((id) => subjectNames.get(id) ?? id).sort((a, b) => a.localeCompare(b)) }]}
                      />
                    )}
                  </td>
                  <td className="px-4 py-3">{formatDate(grade.created_at)}</td>
                  <td className="px-4 py-3">
                    <RowActions
                      disabled={!canWrite}
                      disableDelete={!canWrite || grade.has_dependents}
                      deleteTitle={
                        grade.has_dependents
                          ? "This grade still has classes or students referencing it. Reassign or remove those first."
                          : undefined
                      }
                      onManageSubjects={() => setDialog({ mode: "subjects", record: grade })}
                      onEdit={() => setDialog({ mode: "edit", record: grade })}
                      onDelete={() => handleDelete(grade)}
                    />
                  </td>
                </tr>
              ))
            : null}
        </tbody>
      </table>

      <PaginationBar
        paging={paging}
        itemLabel="grades"
        isLoading={gradesQuery.isLoading}
        onPrevious={() => updateParams({ page: params.page - 1 })}
        onNext={() => updateParams({ page: params.page + 1 })}
        onPageSizeChange={(size) => updateParams({ page: 1, size })}
      />

      {dialog?.mode === "subjects" ? (
        <GradeSubjectsDialog
          grade={dialog.record}
          isSubmitting={subjectsMutation.isPending}
          onClose={() => setDialog(null)}
          onSubmit={(subjectIds) => subjectsMutation.mutate({ id: dialog.record.id, subjectIds })}
        />
      ) : null}

      {dialog && dialog.mode !== "subjects" ? (
        <GradeDialog
          dialog={dialog}
          isSubmitting={createMutation.isPending || updateMutation.isPending}
          onClose={() => setDialog(null)}
          onSubmit={(payload) => {
            if (dialog.mode === "create") createMutation.mutate(payload);
            else updateMutation.mutate({ id: dialog.record.id, payload });
          }}
        />
      ) : null}

      <PageHint id="grades-typical-age">
        Typical Age is a sanity check for students joining or moving into
        this grade. If a student's age is more than 2 years off, the change
        gets blocked unless the grade jump is real. Leave it blank to skip
        the check for this grade.
      </PageHint>
    </PanelFrame>
  );
}
