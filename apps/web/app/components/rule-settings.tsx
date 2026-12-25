import type { ui } from "../i18n";
import { useState } from "react";
const ruleKeys = ["combo", "drawUntil", "stacking"] as const;
const presets = ["classic", "advanced", "custom"] as const;
type Preset = (typeof presets)[number];
export function settings(enabled: boolean) {
  return { combo: enabled, drawUntil: enabled, stacking: enabled };
}
function roomPreset(state: RuleOptions): Preset {
  if (ruleKeys.every((key) => state[key])) return "advanced";
  if (ruleKeys.every((key) => !state[key])) return "classic";
  return "custom";
}
type RuleOptions = ReturnType<typeof settings>;
export function RuleSettings({
  options,
  setOptions,
  t,
}: {
  options: RuleOptions;
  setOptions: (value: RuleOptions) => void;
  t: typeof ui.uk;
}) {
  const [preset, setPreset] = useState<Preset>(() => roomPreset(options));
  return (
    <div className="rule-settings">
      <label htmlFor="preset">{t.mode}</label>
      <select
        id="preset"
        value={preset}
        onChange={(event) => {
          const value = event.target.value as Preset;
          setPreset(value);
          if (value !== "custom") setOptions(settings(value === "advanced"));
        }}
      >
        {presets.map((key) => (
          <option key={key} value={key}>
            {t.modes[key]}
          </option>
        ))}
      </select>
      {ruleKeys.map((key) => (
        <div className="rule-setting" key={key}>
          <label htmlFor={key}>{t.labels[key]}</label>
          <select
            id={key}
            value={options[key] ? "on" : "off"}
            onChange={(event) => {
              setPreset("custom");
              setOptions({
                ...options,
                [key]: event.target.value === "on",
              });
            }}
          >
            <option value="off">{t.off[key]}</option>
            <option value="on">{t.on[key]}</option>
          </select>
        </div>
      ))}
    </div>
  );
}
export function RuleSummary({
  state: s,
  t,
}: {
  state: RuleOptions & { phase: string; players: unknown[]; dir: number };
  t: typeof ui.uk;
}) {
  const playing = s.phase === "play";
  return (
    <>
      <p>
        {t.modes[roomPreset(s)]} · {s.players.length}/8{" "}
        {playing && (s.dir === 1 ? "↻" : "↺")}
      </p>
      <div className="room-settings">
        {ruleKeys.map((key) => (
          <span key={key}>{s[key] ? t.on[key] : t.off[key]}</span>
        ))}
      </div>
    </>
  );
}
