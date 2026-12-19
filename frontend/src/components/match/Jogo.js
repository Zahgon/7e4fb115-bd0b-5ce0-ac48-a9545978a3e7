import { useState, useRef } from "react";
import { toast } from "sonner";
import { apiError } from "@/lib/api";
import { CHECKLIST_ITEMS } from "@/lib/constants";
import { Check } from "lucide-react";
import InfraChecks from "@/components/match/InfraChecks";
import MatchKm from "@/components/match/MatchKm";
import NonConformities from "@/components/match/NonConformities";

export default function Jogo({ match, update }) {
  const [checklist, setChecklist] = useState(match.checklist || {});
  const checklistRef = useRef(match.checklist || {});
  const items = CHECKLIST_ITEMS.filter((i) => !i.homeOnly || match.home_away === "home");
  const keys = items.map((i) => i.key);

  const toggle = async (key) => {
    const prev = checklistRef.current;
    const next = { ...prev, [key]: !prev[key] };
    checklistRef.current = next;
    setChecklist(next);
    try {
      await update({ checklist: next });
    } catch (err) {
      toast.error(apiError(err));
      checklistRef.current = prev;
      setChecklist(prev);
    }
  };

  const done = keys.filter((k) => checklist[k]).length;
  const pct = keys.length ? Math.round((done / keys.length) * 100) : 0;

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm sm:p-6">
      <div className="mb-5 flex items-center justify-between">
        <h3 className="text-lg font-semibold text-slate-900">Checklist de dia de jogo</h3>
        <span className="text-sm font-semibold text-[#0F3875]">
          {done}/{keys.length} · {pct}%
        </span>
      </div>
      <div className="mb-5 h-2 w-full overflow-hidden rounded-full bg-slate-100">
        <div className="h-full rounded-full bg-[#E5A93C] transition-all" style={{ width: `${pct}%` }} />
      </div>

      <div className="space-y-2.5">
        {items.map((item) => {
          const checked = !!checklist[item.key];
          return (
            <button
              key={item.key}
              data-testid={`check-${item.key}`}
              onClick={() => toggle(item.key)}
              className={`flex w-full items-center gap-3 rounded-lg border px-4 py-3.5 text-left transition-colors ${
                checked
                  ? "border-emerald-200 bg-emerald-50"
                  : "border-slate-200 bg-white hover:bg-slate-50"
              }`}
            >
              <span
                className={`grid h-6 w-6 shrink-0 place-items-center rounded-md border-2 transition-colors ${
                  checked ? "border-emerald-500 bg-emerald-500 text-white" : "border-slate-300"
                }`}
              >
                {checked && <Check className="h-4 w-4" strokeWidth={3} />}
              </span>
              <span className={`text-sm font-medium ${checked ? "text-emerald-800 line-through" : "text-slate-700"}`}>
                {item.label}
              </span>
            </button>
          );
        })}
      </div>
      </div>

      <NonConformities match={match} />

      <MatchKm match={match} />

      <InfraChecks match={match} update={update} />
    </div>
  );
}
