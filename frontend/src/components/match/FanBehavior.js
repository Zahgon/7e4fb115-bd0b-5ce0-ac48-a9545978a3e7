import { useState } from "react";
import { toast } from "sonner";
import { apiError } from "@/lib/api";
import { Users, Save, Loader2 } from "lucide-react";

const LABELS = ["Muito fraco", "Fraco", "Insuficiente", "Razoável", "Bom", "Exemplar"];
const COLORS = ["#dc2626", "#ea580c", "#f59e0b", "#eab308", "#65a30d", "#16a34a"];

function Scale({ side, value, onChange }) {
  return (
    <div>
      <div className="flex flex-wrap gap-2">
        {[0, 1, 2, 3, 4, 5].map((n) => {
          const active = value === n;
          return (
            <button
              key={n}
              type="button"
              data-testid={`fan-${side}-${n}`}
              onClick={() => onChange(active ? null : n)}
              title={LABELS[n]}
              style={active ? { backgroundColor: COLORS[n], borderColor: COLORS[n] } : { borderColor: COLORS[n] }}
              className={`grid h-11 w-11 place-items-center rounded-full border-2 text-base font-bold transition-transform hover:scale-110 ${active ? "text-white shadow-md" : "bg-white text-slate-700"}`}
            >
              {n}
            </button>
          );
        })}
      </div>
      <p data-testid={`fan-${side}-label`} className="mt-1.5 text-sm font-semibold" style={{ color: value != null ? COLORS[value] : "#94a3b8" }}>
        {value != null ? `${value} · ${LABELS[value]}` : "Sem avaliação"}
      </p>
    </div>
  );
}

export default function FanBehavior({ match, update }) {
  const fb = match.fan_behavior || {};
  const [rating, setRating] = useState({ us: fb.us ?? null, them: fb.them ?? null, notes: fb.notes || "" });
  const [saving, setSaving] = useState(false);
  const home = match.home_away === "home";
  const sides = home
    ? [["us", "SC Corral", "Equipa da casa"], ["them", match.opponent, "Equipa visitante"]]
    : [["them", match.opponent, "Equipa da casa"], ["us", "SC Corral", "Equipa visitante"]];

  const save = async () => {
    setSaving(true);
    try {
      await update({ fan_behavior: rating });
      toast.success("Avaliação guardada");
    } catch (err) {
      toast.error(apiError(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div data-testid="section-fan-behavior" className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm sm:p-6">
      <div className="mb-2 flex items-center gap-2">
        <Users className="h-5 w-5 text-[#0F3875]" />
        <h3 className="text-lg font-semibold text-slate-900">Comportamento dos adeptos</h3>
      </div>
      <p className="mb-4 text-sm text-slate-500">
        Avalia o comportamento dos adeptos (encarregados de educação e familiares) de cada equipa: 0 = muito fraco, 5 = exemplar.
      </p>
      <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
        {sides.map(([side, name, role]) => (
          <div key={side} className="rounded-xl border border-slate-200 p-4">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#E5A93C]">{role}</p>
            <p className="mb-3 font-condensed text-lg font-bold uppercase text-slate-900">Adeptos · {name}</p>
            <Scale side={side} value={rating[side]} onChange={(v) => setRating((r) => ({ ...r, [side]: v }))} />
          </div>
        ))}
      </div>
      <textarea
        data-testid="fan-notes"
        rows={2}
        className="mt-4 w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-[#E5A93C]"
        placeholder="Observações sobre o comportamento (opcional)"
        value={rating.notes}
        onChange={(e) => setRating((r) => ({ ...r, notes: e.target.value }))}
      />
      <button onClick={save} disabled={saving} data-testid="save-fan-btn" className="mt-3 flex items-center gap-2 rounded-lg bg-[#0F3875] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#15407A] disabled:opacity-60">
        {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} Guardar avaliação
      </button>
    </div>
  );
}
