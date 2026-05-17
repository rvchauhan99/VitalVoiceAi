import React from "react";
import { History, Trash2, User } from "lucide-react";

export default function PatientHistory({ records, onSelect, onDelete, activeId }) {
  return (
    <div className="flex flex-col h-full" data-testid="patient-history">
      <div className="flex items-center justify-between mb-4">
        <span className="text-[11px] uppercase tracking-[0.28em] text-[#5C5C5C] font-semibold inline-flex items-center gap-2">
          <History className="w-3.5 h-3.5" />
          History
        </span>
        <span className="font-data text-xs text-[#8A8A8A]" data-testid="history-count">
          {records.length} record{records.length === 1 ? "" : "s"}
        </span>
      </div>

      {records.length === 0 ? (
        <div className="text-sm text-[#8A8A8A] bg-[#F2F0EA] p-4 border-l-2 border-[#1E3932]/30" data-testid="history-empty">
          No saved records yet. Record a patient's vitals, hit save, and they'll appear here.
        </div>
      ) : (
        <div className="space-y-px max-h-[520px] overflow-auto">
          {records.map((r) => (
            <button
              key={r.id}
              onClick={() => onSelect(r)}
              data-testid={`history-item-${r.id}`}
              className={`w-full text-left p-3 border border-[#1E3932]/10 transition-colors group flex items-start gap-3 ${
                activeId === r.id ? "bg-[#1E3932] text-white" : "bg-white hover:bg-[#F2F0EA]"
              }`}
            >
              <div className={`w-8 h-8 flex items-center justify-center shrink-0 ${activeId === r.id ? "bg-white/15" : "bg-[#F2F0EA]"}`}>
                <User className={`w-4 h-4 ${activeId === r.id ? "text-white" : "text-[#1E3932]"}`} />
              </div>
              <div className="flex-1 min-w-0">
                <div className="font-display text-sm font-semibold truncate">
                  {r.patientName || "Unnamed Patient"}
                </div>
                <div className={`font-data text-[11px] mt-0.5 ${activeId === r.id ? "text-white/70" : "text-[#8A8A8A]"}`}>
                  {r.heightFeet != null && r.heightFeet !== ""
                    ? `${r.heightFeet}'${r.heightInches ?? 0}"`
                    : ""}
                  {r.weightLbs != null && r.weightLbs !== ""
                    ? `${r.heightFeet != null && r.heightFeet !== "" ? " · " : ""}${r.weightLbs} lbs`
                    : ""}
                  {r.bloodPressure
                    ? `${r.heightFeet != null || r.weightLbs != null ? " · " : ""}BP ${r.bloodPressure}`
                    : ""}
                  {r.pulse ? ` · HR ${r.pulse}` : ""}
                  {r.temperature ? ` · ${r.temperature}°F` : ""}
                </div>
                <div className={`font-data text-[10px] mt-1 ${activeId === r.id ? "text-white/60" : "text-[#8A8A8A]/70"}`}>
                  {new Date(r.createdAt).toLocaleString()}
                </div>
              </div>
              <span
                role="button"
                tabIndex={0}
                onClick={(e) => { e.stopPropagation(); onDelete(r.id); }}
                onKeyDown={(e) => { if (e.key === "Enter") { e.stopPropagation(); onDelete(r.id); } }}
                data-testid={`delete-record-${r.id}`}
                className={`opacity-0 group-hover:opacity-100 transition-opacity ${activeId === r.id ? "text-white/70 hover:text-white" : "text-[#8A8A8A] hover:text-[#C05A44]"}`}
              >
                <Trash2 className="w-4 h-4" />
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
