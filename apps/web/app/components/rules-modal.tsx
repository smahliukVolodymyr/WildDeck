import type { ui } from "../i18n";
import type { RefObject } from "react";
import { Card } from "./card";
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
      <div className="card-guide">
        {[7, 20, 33, 46, 11, 144].map((card, i) => (
          <div key={card}>
            <Card c={card} />
            <span>{t.specials[i]}</span>
          </div>
        ))}
      </div>
      {t.instructions.map((rule) => (
        <p key={rule}>{rule}</p>
      ))}
    </dialog>
  );
}
