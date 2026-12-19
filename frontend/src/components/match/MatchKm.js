import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { api, apiError } from "@/lib/api";
import { VEHICLE_TYPES, vehicleTypeLabel } from "@/lib/constants";
import { Truck, Plus, Trash2, Loader2, Save } from "lucide-react";

const inputCls =
  "w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-[#E5A93C]";
const empty = { plate: "", vehicle_type: "carrinha_9", driver: "", km_start: "", km_end: "" };
const num = (v) => (v === "" || v == null ? null : Number(v));
const kmOf = (l) => (l.km_start != null && l.km_end != null ? l.km_end - l.km_start : null);

function KmRow({ log, onSaved, onDelete }) {
  const [f, setF] = useState({ km_start: log.km_start ?? "", km_end: log.km_end ?? "", driver: log.driver || "" });
  const [saving, setSaving] = useState(false);
  const save = async () => {
    setSaving(true);
    try {
      await api.put(`/vehicle-logs/${log.id}`, { ...log, driver: f.driver, km_start: num(f.km_start), km_end: num(f.km_end) });
      toast.success("Km guardados");
      onSaved();
    } catch (err) {
      toast.error(apiError(err));
    } finally {
      setSaving(false);
    }
  };
  const km = kmOf(log);
  return (
    <div data-testid={`match-km-row-${log.id}`} className="rounded-xl border border-slate-200 p-4">
      <div className="mb-3 flex items-center justify-between gap-2">
        <div>
          <p className="font-bold text-slate-900">{log.plate || "Sem matrícula"}</p>
          <p className="text-xs text-slate-500">{vehicleTypeLabel(log.vehicle_type)}</p>
        </div>
        <span className="rounded-full bg-[#0F3875]/10 px-3 py-1 text-sm font-bold text-[#0F3875]">{km != null ? `${km} km` : "—"}</span>
      </div>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr,120px,120px,auto,auto]">
        <input className={inputCls} placeholder="Condutor" value={f.driver} onChange={(e) => setF({ ...f, driver: e.target.value })} data-testid={`match-km-driver-${log.id}`} />
        <input className={inputCls} type="number" placeholder="Km partida" value={f.km_start} onChange={(e) => setF({ ...f, km_start: e.target.value })} data-testid={`match-km-start-${log.id}`} />
        <input className={inputCls} type="number" placeholder="Km chegada" value={f.km_end} onChange={(e) => setF({ ...f, km_end: e.target.value })} data-testid={`match-km-end-${log.id}`} />
        <button onClick={save} disabled={saving} data-testid={`match-km-save-${log.id}`} className="flex items-center justify-center gap-1.5 rounded-lg bg-[#E5A93C] px-4 py-2 text-sm font-semibold text-[#15407A] hover:bg-[#d97706] disabled:opacity-60">
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} Guardar
        </button>
        <button onClick={() => onDelete(log)} data-testid={`match-km-delete-${log.id}`} className="grid place-items-center rounded-lg border border-slate-200 px-3 text-slate-400 hover:border-red-200 hover:bg-red-50 hover:text-red-600">
          <Trash2 className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}

export default function MatchKm({ match }) {
  const [logs, setLogs] = useState([]);
  const [form, setForm] = useState(empty);
  const [adding, setAdding] = useState(false);

  const load = useCallback(async () => {
    const { data } = await api.get(`/vehicle-logs?match_id=${match.id}`);
    setLogs(data);
  }, [match.id]);

  useEffect(() => {
    load().catch((err) => toast.error(apiError(err)));
  }, [load]);

  const add = async () => {
    if (!form.plate.trim()) return toast.error("Indica a matrícula");
    setAdding(true);
    try {
      await api.post("/vehicle-logs", { ...form, match_id: match.id, km_start: num(form.km_start), km_end: num(form.km_end) });
      setForm(empty);
      await load();
      toast.success("Viatura adicionada");
    } catch (err) {
      toast.error(apiError(err));
    } finally {
      setAdding(false);
    }
  };

  const remove = async (log) => {
    if (!window.confirm("Eliminar este registo de km?")) return;
    try {
      await api.delete(`/vehicle-logs/${log.id}`);
      await load();
    } catch (err) {
      toast.error(apiError(err));
    }
  };

  const total = logs.reduce((s, l) => s + (kmOf(l) || 0), 0);

  return (
    <div data-testid="section-match-km" className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm sm:p-6">
      <div className="mb-4 flex items-center justify-between">
        <h3 className="flex items-center gap-2 text-lg font-semibold text-slate-900">
          <Truck className="h-5 w-5 text-[#0F3875]" /> Km percorridos
        </h3>
        <span data-testid="match-km-total" className="text-sm font-semibold text-[#0F3875]">Total: {total} km</span>
      </div>

      <div className="space-y-3">
        {logs.length === 0 && (
          <p className="rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-5 text-center text-sm text-slate-500">
            Sem viaturas registadas para este jogo.
          </p>
        )}
        {logs.map((l) => (
          <KmRow key={l.id} log={l} onSaved={load} onDelete={remove} />
        ))}
      </div>

      <div className="mt-4 grid grid-cols-1 gap-2 rounded-xl bg-slate-50 p-3 sm:grid-cols-3 lg:grid-cols-6">
        <input className={inputCls} placeholder="Matrícula" value={form.plate} onChange={(e) => setForm({ ...form, plate: e.target.value })} data-testid="match-km-plate" />
        <select className={inputCls} value={form.vehicle_type} onChange={(e) => setForm({ ...form, vehicle_type: e.target.value })} data-testid="match-km-type">
          {VEHICLE_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
        </select>
        <input className={inputCls} placeholder="Condutor" value={form.driver} onChange={(e) => setForm({ ...form, driver: e.target.value })} data-testid="match-km-new-driver" />
        <input className={inputCls} type="number" placeholder="Km partida" value={form.km_start} onChange={(e) => setForm({ ...form, km_start: e.target.value })} data-testid="match-km-new-start" />
        <input className={inputCls} type="number" placeholder="Km chegada" value={form.km_end} onChange={(e) => setForm({ ...form, km_end: e.target.value })} data-testid="match-km-new-end" />
        <button onClick={add} disabled={adding} data-testid="match-km-add-btn" className="flex items-center justify-center gap-1.5 rounded-lg bg-[#0F3875] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#15407A] disabled:opacity-60">
          {adding ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />} Adicionar
        </button>
      </div>
    </div>
  );
}
