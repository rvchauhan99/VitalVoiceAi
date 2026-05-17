import React, { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { CheckCircle2, AlertTriangle, Activity, Sparkles } from "lucide-react";

const FIELDS = [
  { key: "patientName", label: "Patient Name", type: "text", placeholder: "e.g. John Doe", col: 2 },
  { key: "age", label: "Age", type: "number", placeholder: "—" },
  { key: "gender", label: "Gender", type: "select", options: ["", "male", "female", "other"] },
  { key: "heightFeet", label: "Height (ft)", type: "number", placeholder: "5", min: 1, max: 8 },
  { key: "heightInches", label: "Height (in)", type: "number", placeholder: "10", min: 0, max: 11 },
  { key: "weightLbs", label: "Weight (lbs)", type: "number", step: "0.1", placeholder: "165" },
  { key: "temperature", label: "Temperature (°F)", type: "number", step: "0.1", placeholder: "98.6" },
  { key: "bloodPressure", label: "Blood Pressure", type: "text", placeholder: "120/80" },
  { key: "pulse", label: "Pulse (bpm)", type: "number", placeholder: "72" },
  { key: "spo2", label: "SpO₂ (%)", type: "number", placeholder: "98" },
  { key: "respiratoryRate", label: "Respiratory Rate", type: "number", placeholder: "16" },
];

function InsightBadge({ insight }) {
  if (!insight) return null;
  const styles = {
    normal: "bg-[#8A9A86]/12 text-[#5A6B59] border border-[#8A9A86]/30",
    warning: "bg-[#E8A365]/15 text-[#A36126] border border-[#E8A365]/35",
    critical: "bg-[#C05A44]/12 text-[#9A3F2D] border border-[#C05A44]/35",
  };
  const Icon = insight.level === "normal" ? CheckCircle2 : insight.level === "warning" ? Activity : AlertTriangle;
  return (
    <span
      className={`inline-flex items-center gap-1 px-2 py-1 text-[10px] font-data uppercase tracking-wider ${styles[insight.level]}`}
      data-testid={`insight-${insight.field}`}
      title={insight.message}
    >
      <Icon className="w-3 h-3" strokeWidth={1.8} />
      {insight.message}
    </span>
  );
}

export default function VitalForm({ values, onChange, autoFilled, insights, onSave, onClear, saving }) {
  const insightFor = (key) => insights?.find((i) => i.field === key);

  return (
    <div className="flex flex-col h-full" data-testid="vital-form-section">
      <div className="flex items-baseline justify-between mb-5">
        <span className="text-[11px] uppercase tracking-[0.28em] text-[#5C5C5C] font-semibold">
          Patient Vitals
        </span>
        <span className="font-data text-xs text-[#8A8A8A]">
          Auto-fill enabled
        </span>
      </div>

      <div className="grid grid-cols-2 gap-x-6 gap-y-5">
        {FIELDS.map((f) => (
          <FieldRow
            key={f.key}
            field={f}
            value={values[f.key] ?? ""}
            onChange={(v) => onChange(f.key, v)}
            autoFilled={autoFilled?.has?.(f.key)}
            insight={insightFor(f.key)}
          />
        ))}
        <div className="col-span-2">
          <FieldLabel>Clinical Notes</FieldLabel>
          <textarea
            data-testid="input-notes"
            rows={2}
            value={values.notes ?? ""}
            onChange={(e) => onChange("notes", e.target.value)}
            placeholder="Additional observations…"
            className="w-full bg-transparent border-b border-[#1E3932]/15 focus:border-[#1E3932] outline-none py-2 font-data text-base resize-none placeholder:text-[#8A8A8A]/60"
          />
        </div>
      </div>

      <div className="mt-8 flex items-center gap-3">
        <button
          type="button"
          onClick={onSave}
          disabled={saving}
          data-testid="save-record-button"
          className="inline-flex items-center gap-2 bg-[#1E3932] hover:bg-[#162a25] disabled:opacity-60 text-white px-6 py-3 font-medium tracking-wide transition-all border border-[#1E3932]"
        >
          <Sparkles className="w-4 h-4" />
          {saving ? "Saving…" : "Save Patient Record"}
        </button>
        <button
          type="button"
          onClick={onClear}
          data-testid="clear-form-button"
          className="inline-flex items-center gap-2 bg-transparent hover:bg-[#F2F0EA] text-[#1E3932] px-5 py-3 font-medium tracking-wide transition-all border border-[#1E3932]/20"
        >
          Clear
        </button>
      </div>
    </div>
  );
}

function FieldLabel({ children }) {
  return (
    <label className="block text-[10px] uppercase tracking-[0.22em] text-[#5C5C5C] font-semibold mb-1">
      {children}
    </label>
  );
}

function FieldRow({ field, value, onChange, autoFilled, insight }) {
  const [flash, setFlash] = useState(false);
  useEffect(() => {
    if (autoFilled) {
      setFlash(true);
      const t = setTimeout(() => setFlash(false), 1700);
      return () => clearTimeout(t);
    }
  }, [autoFilled, value]);

  const baseInput =
    "w-full bg-transparent border-b border-[#1E3932]/15 focus:border-[#1E3932] outline-none py-2 font-data text-lg text-[#1A1A1A] placeholder:text-[#8A8A8A]/60 transition-colors";
  const cls = `col-span-${field.col || 1}`;
  const colCls = field.col === 2 ? "col-span-2" : "col-span-1";

  return (
    <div className={`${colCls} relative`}>
      <div className="flex items-center justify-between">
        <FieldLabel>{field.label}</FieldLabel>
        <AnimatePresence>
          {insight && (
            <motion.div initial={{ opacity: 0, y: -3 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
              <InsightBadge insight={insight} />
            </motion.div>
          )}
        </AnimatePresence>
      </div>
      <div className={`relative ${flash ? "vv-flash" : ""}`}>
        {field.type === "select" ? (
          <select
            data-testid={`input-${field.key}`}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            className={`${baseInput} appearance-none`}
          >
            {field.options.map((o) => (
              <option key={o || "empty"} value={o}>
                {o ? o.charAt(0).toUpperCase() + o.slice(1) : "—"}
              </option>
            ))}
          </select>
        ) : (
          <input
            data-testid={`input-${field.key}`}
            type={field.type}
            step={field.step}
            min={field.min}
            max={field.max}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            placeholder={field.placeholder}
            className={baseInput}
          />
        )}
        {autoFilled && (
          <span className="absolute right-0 -top-1 text-[9px] font-data tracking-widest text-[#8A9A86] uppercase">
            AI
          </span>
        )}
      </div>
    </div>
  );
}
