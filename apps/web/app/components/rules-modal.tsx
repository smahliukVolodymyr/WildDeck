import type { ui } from "../i18n";
import type { RefObject } from "react";
export function RulesModal({
  dialog,
  t,
}: {
  dialog: RefObject<HTMLDialogElement | null>;
  t: typeof ui.uk;
}) {
  return (
    <dialog ref={dialog}>
      <button
        style={{ float: "right" }}
        aria-label={t.close}
        onClick={() => dialog.current?.close()}
      >
        ✕
      </button>
      <h2>{t.how}</h2>
      {t.instructions.map((rule) => (
        <p key={rule}>{rule}</p>
      ))}
    </dialog>
  );
}
