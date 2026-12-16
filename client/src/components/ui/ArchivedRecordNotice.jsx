import { RotateCcw } from "lucide-react";
import { Link } from "react-router";
import { Button } from "./Button.jsx";
import { PanelMessage } from "./PanelMessage.jsx";

// Shown in place of a record that was archived. Only Super Admin gets here (the server answers 410 to no one else),
// and only Super Admin may restore it.
export function ArchivedRecordNotice({
  noun,
  listPath,
  canRestore,
  restoring = false,
  onRestore,
}) {
  return (
    <PanelMessage>
      <p className="font-semibold text-(--mws-charcoal)">
        This {noun} is archived.
      </p>
      <p className="mt-1">Restore it to open the record again.</p>
      <div className="mt-4 flex justify-center gap-2">
        <Button asChild variant="secondary">
          <Link to={listPath}>Back to Trash</Link>
        </Button>
        {canRestore ? (
          <Button type="button" loading={restoring} onClick={onRestore}>
            <RotateCcw size={15} /> Restore
          </Button>
        ) : null}
      </div>
    </PanelMessage>
  );
}
