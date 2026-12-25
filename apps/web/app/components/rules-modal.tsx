import { useState, type RefObject } from "react";
import { X } from "lucide-react";
import type { ui } from "../i18n";
import { Card } from "./card";
import "./rules.css";

export function RulesModal({
  dialog,
  t,
}: {
  dialog: RefObject<HTMLDialogElement | null>;
  t: typeof ui.uk;
}) {
  const [section, setSection] = useState(0);
  return (
    <dialog
      ref={dialog}
      className="guide"
      aria-labelledby="guide-title"
      onClose={() => setSection(0)}
    >
      <div className="guide-head">
        <h2 id="guide-title">{t.how}</h2>
        <button aria-label={t.close} onClick={() => dialog.current?.close()}>
          <X size={20} />
        </button>
      </div>
      <div className="guide-nav" role="group" aria-label={t.how}>
        {t.sections.map((label, i) => (
          <button
            key={i}
            aria-pressed={section === i}
            onClick={() => setSection(i)}
          >
            {label}
          </button>
        ))}
      </div>
      <div className="guide-scroll" key={section} tabIndex={0}>
        {section === 1
          ? [7, 20, 33, 46, 11, 144].map((card, i) => (
              <div key={card} className="guide-row">
                <Card c={card} />
                <div>
                  <h3>{t.specials[i]}</h3>
                  <p>{t.effects[i]}</p>
                </div>
              </div>
            ))
          : (section === 0 ? t.basics : t.variants).map(([label, text], i) => (
              <div key={label} className="guide-row">
                <b className="guide-index">{i + 1}</b>
                <div>
                  <h3>{label}</h3>
                  <p>{text}</p>
                </div>
              </div>
            ))}
      </div>
    </dialog>
  );
}
