import { useState } from "react";
import { toast } from "sonner";
import { api, apiError, fileUrl } from "@/lib/api";
import { AlertTriangle, Plus, Trash2, Save, Loader2, Upload, X, FileText, MapPin } from "lucide-react";

const inputCls =
  "w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-[#E5A93C]";

const genId = () =>
  typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : String(Date.now() + Math.random());

const normalize = (list) =>
  (list || []).map((r) => ({
    id: r.id || genId(),
    local: r.local || "",
    description: r.description || "",
    photos: r.photos || [],
  }));

export default function InfraChecks({ match, update }) {
  const [records, setRecords] = useState(() => normalize(match.infra_checks));
  const [saving, setSaving] = useState(false);
  const [uploadingId, setUploadingId] = useState(null);

  const addRecord = () =>
    setRecords((rs) => [...rs, { id: genId(), local: "", description: "", photos: [] }]);
  const setField = (id, field, value) =>
    setRecords((rs) => rs.map((r) => (r.id === id ? { ...r, [field]: value } : r)));

  const persist = (recs) => update({ infra_checks: recs });

  const removeRecord = async (id) => {
    if (!window.confirm("Eliminar este registo de anomalia?")) return;
    const next = records.filter((r) => r.id !== id);
    setRecords(next);
    try {
      await persist(next);
    } catch (e) {
      toast.error(apiError(e));
    }
  };

  const saveAll = async () => {
    setSaving(true);
    try {
      await persist(records);
      toast.success("Verificação guardada");
    } catch (e) {
      toast.error(apiError(e));
    } finally {
      setSaving(false);
    }
  };

  const uploadPhoto = async (rid, file) => {
    setUploadingId(rid);
    try {
      // ensure the record exists server-side before attaching photos
      await persist(records);
      const fd = new FormData();
      fd.append("file", file);
      const { data: ref } = await api.post(`/matches/${match.id}/infra/${rid}/photo`, fd);
      setRecords((rs) => rs.map((r) => (r.id === rid ? { ...r, photos: [...(r.photos || []), ref] } : r)));
      toast.success("Foto anexada");
    } catch (e) {
      toast.error(apiError(e));
    } finally {
      setUploadingId(null);
    }
  };

  const removePhoto = async (rid, fid) => {
    try {
      await api.delete(`/matches/${match.id}/infra/${rid}/photo/${fid}`);
      setRecords((rs) =>
        rs.map((r) => (r.id === rid ? { ...r, photos: (r.photos || []).filter((p) => p.id !== fid) } : r))
      );
    } catch (e) {
      toast.error(apiError(e));
    }
  };

  return (
    <div data-testid="section-infra" className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm sm:p-6">
      <div className="mb-2 flex items-center gap-2">
        <AlertTriangle className="h-5 w-5 text-[#E5A93C]" />
        <h3 className="text-lg font-semibold text-slate-900">Verificação das infraestruturas</h3>
      </div>
      <p className="mb-4 text-sm text-slate-500">
        Regista anomalias, avarias ou zonas estragadas (balneário, banco de suplentes, etc.) com fotos, para que danos
        já existentes não sejam imputados aos atletas.
      </p>

      <div className="space-y-4">
        {records.length === 0 && (
          <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50 px-4 py-6 text-center text-sm text-slate-500">
            Sem anomalias registadas. Adiciona um registo se encontrares algo danificado.
          </div>
        )}

        {records.map((r, idx) => (
          <div key={r.id} data-testid={`infra-record-${r.id}`} className="rounded-xl border border-slate-200 bg-slate-50 p-4">
            <div className="mb-3 flex items-center justify-between gap-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">Anomalia {idx + 1}</span>
              <button
                onClick={() => removeRecord(r.id)}
                data-testid={`infra-remove-${r.id}`}
                className="grid h-8 w-8 place-items-center rounded-lg text-slate-400 hover:bg-red-50 hover:text-red-600"
                title="Eliminar registo"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>

            <div className="mb-3 grid grid-cols-1 gap-2 sm:grid-cols-[220px,1fr] sm:items-start">
              <div className="relative">
                <MapPin className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  list="infra-locais"
                  data-testid={`infra-local-${r.id}`}
                  className={`${inputCls} pl-9`}
                  placeholder="Local"
                  value={r.local}
                  onChange={(e) => setField(r.id, "local", e.target.value)}
                />
              </div>
              <textarea
                data-testid={`infra-desc-${r.id}`}
                rows={2}
                className={inputCls}
                placeholder="Descreve a anomalia (ex.: azulejo partido junto ao chuveiro)"
                value={r.description}
                onChange={(e) => setField(r.id, "description", e.target.value)}
              />
            </div>

            <div className="flex flex-wrap gap-3">
              {(r.photos || []).map((p) => {
                const isImg = (p.content_type || "").startsWith("image/");
                return (
                  <div
                    key={p.id}
                    data-testid={`infra-photo-${p.id}`}
                    className="group relative h-24 w-24 overflow-hidden rounded-lg border border-slate-200 bg-white"
                  >
                    <a href={fileUrl(p.id)} target="_blank" rel="noreferrer" className="block h-full w-full">
                      {isImg ? (
                        <img src={fileUrl(p.id)} alt={p.filename} className="h-full w-full object-cover" />
                      ) : (
                        <div className="flex h-full w-full flex-col items-center justify-center gap-1 p-2 text-center">
                          <FileText className="h-7 w-7 text-[#0F3875]" />
                          <span className="line-clamp-2 text-[10px] text-slate-500">{p.filename}</span>
                        </div>
                      )}
                    </a>
                    <button
                      type="button"
                      data-testid={`infra-photo-remove-${p.id}`}
                      onClick={() => removePhoto(r.id, p.id)}
                      className="absolute right-1 top-1 grid h-6 w-6 place-items-center rounded-full bg-black/60 text-white opacity-0 transition-opacity hover:bg-red-600 group-hover:opacity-100"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                );
              })}

              <label
                data-testid={`infra-upload-${r.id}`}
                className="flex h-24 w-24 cursor-pointer flex-col items-center justify-center gap-1 rounded-lg border-2 border-dashed border-slate-300 bg-white text-slate-500 transition-colors hover:border-[#E5A93C] hover:text-[#0F3875]"
              >
                {uploadingId === r.id ? (
                  <Loader2 className="h-6 w-6 animate-spin" />
                ) : (
                  <>
                    <Upload className="h-6 w-6" />
                    <span className="text-[11px]">Foto</span>
                  </>
                )}
                <input
                  type="file"
                  accept="image/*,application/pdf,.pdf"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    e.target.value = "";
                    if (f) uploadPhoto(r.id, f);
                  }}
                />
              </label>
            </div>
          </div>
        ))}
      </div>

      <datalist id="infra-locais">
        <option value="Balneário" />
        <option value="Balneário adversário" />
        <option value="Banco de suplentes" />
        <option value="Túnel de acesso" />
        <option value="Relvado / Recinto" />
        <option value="Balneário de arbitragem" />
      </datalist>

      <div className="mt-4 flex flex-wrap gap-2">
        <button
          onClick={addRecord}
          data-testid="infra-add-btn"
          className="flex items-center gap-2 rounded-lg border border-dashed border-slate-300 px-3 py-2 text-sm font-medium text-[#0F3875] transition-colors hover:border-[#E5A93C] hover:bg-slate-50"
        >
          <Plus className="h-4 w-4" /> Adicionar anomalia
        </button>
        <button
          onClick={saveAll}
          disabled={saving}
          data-testid="infra-save-btn"
          className="flex items-center gap-2 rounded-lg bg-[#E5A93C] px-5 py-2.5 text-sm font-semibold text-[#15407A] hover:bg-[#d97706] disabled:opacity-60"
        >
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
          Guardar verificação
        </button>
      </div>
    </div>
  );
}
