import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { api, apiError } from "@/lib/api";
import { MATCH_ESCALOES } from "@/lib/constants";
import { RefreshCw, Loader2, CheckCircle2, AlertTriangle, Clock, Link2 } from "lucide-react";

const fmt = (iso) => (iso ? new Date(iso).toLocaleString("pt-PT", { dateStyle: "short", timeStyle: "short" }) : "—");

export default function FpfPage() {
  const [status, setStatus] = useState(null);
  const [maps, setMaps] = useState([]);
  const [starting, setStarting] = useState(false);
  const wasRunning = useRef(false);

  const load = useCallback(async () => {
    try {
      const [s, m] = await Promise.all([api.get("/fpf/status"), api.get("/fpf/mappings")]);
      if (wasRunning.current && !s.data.running) {
        s.data.error ? toast.error("Importação falhou") : toast.success("Importação concluída");
      }
      wasRunning.current = s.data.running;
      setStatus(s.data);
      setMaps(m.data);
    } catch (e) {
      toast.error(apiError(e));
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (!status?.running) return undefined;
    const t = setInterval(load, 3000);
    return () => clearInterval(t);
  }, [status?.running, load]);

  const sync = async () => {
    setStarting(true);
    try {
      await api.post("/fpf/sync");
      wasRunning.current = true;
      setStatus((s) => ({ ...(s || {}), running: true }));
      toast.info("Importação iniciada — pode demorar 1 a 2 minutos");
    } catch (e) {
      toast.error(apiError(e));
    } finally {
      setStarting(false);
    }
  };

  const setEsc = async (mp, escalao) => {
    try {
      const { data } = await api.put(`/fpf/mappings/${mp.id}`, { escalao });
      toast.success(`Escalão atualizado (${data.updated} jogos)`);
      load();
    } catch (e) {
      toast.error(apiError(e));
    }
  };

  if (!status)
    return (
      <div className="flex h-64 items-center justify-center">
        <Loader2 className="h-7 w-7 animate-spin text-[#0F3875]" />
      </div>
    );

  return (
    <div className="space-y-6" data-testid="fpf-page">
      <div className="flex items-center gap-3">
        <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#0F3875] text-white">
          <RefreshCw className="h-6 w-6" />
        </div>
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Importação FPF</h1>
          <p className="text-sm text-slate-500">Jogos da Associação de Futebol de Vale Verde · U7 a U17</p>
        </div>
      </div>

      <StatusCard status={status} onSync={sync} starting={starting} />
      <MappingsTable maps={maps} onChange={setEsc} />
    </div>
  );
}

function StatusCard({ status, onSync, starting }) {
  const st = status.stats || {};
  return (
    <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm sm:p-6" data-testid="fpf-status-card">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1.5 text-sm">
          <p className="flex items-center gap-2 text-slate-600">
            <Clock className="h-4 w-4 text-[#0F3875]" /> Última importação:{" "}
            <strong data-testid="fpf-last-run">{fmt(status.last_run)}</strong>
          </p>
          <p className="text-slate-500">
            Importação automática todos os dias às 06:00. Jogos importados:{" "}
            <strong data-testid="fpf-imported-count">{status.imported ?? 0}</strong>
          </p>
          {status.last_ok && !status.error && (
            <p className="flex items-center gap-2 text-emerald-700" data-testid="fpf-last-stats">
              <CheckCircle2 className="h-4 w-4" /> {st.created || 0} novos · {st.updated || 0} atualizados · {st.competitions || 0} provas
              {st.errors ? ` · ${st.errors} com erro` : ""}
            </p>
          )}
          {status.error && (
            <p className="flex items-center gap-2 text-red-600" data-testid="fpf-error">
              <AlertTriangle className="h-4 w-4" /> {status.error}
            </p>
          )}
        </div>
        <button
          onClick={onSync}
          disabled={status.running || starting}
          data-testid="fpf-sync-btn"
          className="flex items-center gap-2 rounded-xl bg-[#E5A93C] px-5 py-2.5 text-sm font-bold text-[#15407A] shadow-sm transition-colors hover:bg-[#d97706] disabled:opacity-60"
        >
          {status.running || starting ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
          {status.running ? "A importar…" : "Importar agora"}
        </button>
      </div>
    </div>
  );
}

function MappingsTable({ maps, onChange }) {
  return (
    <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm sm:p-6" data-testid="fpf-mappings">
      <div className="mb-1 flex items-center gap-2">
        <Link2 className="h-5 w-5 text-[#0F3875]" />
        <h3 className="text-lg font-semibold text-slate-900">Provas e escalões</h3>
      </div>
      <p className="mb-4 text-sm text-slate-500">
        Cada equipa do clube numa prova da AFVV fica associada a um escalão. Se a sugestão automática não estiver certa, altera aqui — todos os jogos dessa prova passam para o escalão escolhido.
      </p>
      {maps.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-6 text-center text-sm text-slate-500">
          Ainda não há provas importadas. Carrega em «Importar agora».
        </div>
      ) : (
        <div className="space-y-2">
          {maps.map((mp) => (
            <div key={mp.id} data-testid={`fpf-map-${mp.id}`} className="flex flex-col gap-2 rounded-xl border border-slate-200 p-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <p className="truncate font-semibold text-slate-900">{mp.competition_label || mp.competition}</p>
                <p className="text-xs text-slate-500">
                  {mp.category_label || mp.category} · {mp.team_name} · {mp.matches} {mp.matches === 1 ? "jogo" : "jogos"}
                </p>
              </div>
              <select
                data-testid={`fpf-map-escalao-${mp.id}`}
                value={mp.escalao}
                onChange={(e) => onChange(mp, e.target.value)}
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-[#E5A93C]"
              >
                {MATCH_ESCALOES.map((x) => (
                  <option key={x} value={x}>{x}</option>
                ))}
              </select>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
