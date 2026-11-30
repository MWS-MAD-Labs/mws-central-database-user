import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Button } from "../../../components/ui/Button.jsx";
import { ChecklistPicker } from "../../../components/ui/ChecklistPicker.jsx";
import { CrudDialog } from "../../../components/ui/CrudDialog.jsx";
import { LIMITS } from "../../../lib/limits.js";
import { subjectsApi } from "../../master-data/api/masterDataApi.js";

// The subjects of one grade, chosen from every subject there is. A class of the grade has them taught by its subject teacher, or by its homeroom teacher
// when it has none, so this is where it is told which subjects a homeroom teacher holds.
export function GradeSubjectsDialog({ grade, isSubmitting, onClose, onSubmit }) {
  const [selected, setSelected] = useState(() => grade.subject_ids ?? []);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const subjectsQuery = useQuery({
    queryKey: ["subjects", "options"],
    queryFn: () => subjectsApi.list({ size: 100 }),
    staleTime: 60_000,
  });
  const items = (subjectsQuery.data?.data ?? []).map((subject) => ({ id: subject.id, label: subject.name }));
  const tooMany = selected.length > LIMITS.GRADE_SUBJECTS_MAX;

  function toggle(id) {
    setSelected((current) => (current.includes(id) ? current.filter((item) => item !== id) : [...current, id]));
  }

  function toggleAll(checked) {
    setSelected(checked ? items.map((item) => item.id) : []);
  }

  return (
    <CrudDialog
      title={`Subjects of ${grade.name}`}
      onClose={onClose}
      footer={
        <>
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="button" loading={isSubmitting} disabled={tooMany} onClick={() => onSubmit(selected)}>
            Save
          </Button>
        </>
      }
    >
      <div className="grid gap-3">
        <p className="text-sm text-(--mws-muted)">
          A subject with no subject teacher in a class of this grade is taught by its homeroom teacher.
        </p>
        <ChecklistPicker
          items={items}
          selectedIds={selected}
          onToggle={toggle}
          onToggleAll={toggleAll}
          isLoading={subjectsQuery.isLoading}
          page={page}
          onPageChange={setPage}
          pageSize={pageSize}
          onPageSizeChange={(size) => {
            setPageSize(size);
            setPage(1);
          }}
          itemLabel="subject"
          emptyMessage="No subject yet. Add subjects in Academic master data first."
        />
        <p className="text-xs text-(--mws-muted)">{`${selected.length}/${LIMITS.GRADE_SUBJECTS_MAX} selected`}</p>
      </div>
    </CrudDialog>
  );
}
