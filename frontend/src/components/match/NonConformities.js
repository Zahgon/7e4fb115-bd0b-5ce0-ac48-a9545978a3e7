import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { api, apiError, fileUrl } from "@/lib/api";
import { AlertTriangle, Camera, ImageUp, Loader2, Plus, Save, Trash2, X } from "lucide-react";

const MAX = 3;
const photosOf = (it) => it.photos || (it.photo ? [it.photo] : []);

const inputCls =
  "w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-[#E5A93C]";

function NcItem({ matchId, item, onRemoved }) {
  const [caption, setCaption] = useState(item.caption || "");
  const [saving, setSaving] = useState(false);
  const dirty = caption.trim() !== (item.caption || "");

  const save = async () => {
    setSaving(true);
    try {
      await api.put(`/matches/${matchId}/nonconformities/${item.id}`, { caption });
      item.caption = caption.trim();
      toast.success("Legenda guardada");
    } catch (err) {
      toast.error(apiError(err));
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    if (!window.confirm("Eliminar esta não conformidade?")) return;
    try {
      await api.delete(`/matches/${matchId}/nonconformities/${item.id}`);
      onRemoved(item.id);
    } catch (err) {
      toast.error(apiError(err));
    }
  };

  return (
    <div data-testid={`nc-item-${item.id}`} className="flex flex-col gap-3 rounded-xl border border-slate-200 p-3 sm:flex-row">
      <div className="grid shrink-0 grid-cols-3 gap-1.5 sm:w-48">
        {photosOf(item).map((p, i) => (
          <a key={p.id} href={fileUrl(p.id)} target="_blank" rel="noreferrer" data-testid={`nc-photo-${item.id}-${i}`}>
            <img src={fileUrl(p.id)} alt={item.caption || "Não conformidade"} className="h-20 w-full rounded-lg object-cover" />
          </a>
        ))}
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <textarea
          data-testid={`nc-caption-${item.id}`}
          rows={3}
          className={inputCls}
          value={caption}
          onChange={(e) => setCaption(e.target.value)}
        />
        <div className="flex gap-2">
          {dirty && (
            <button onClick={save} disabled={saving} data-testid={`nc-save-${item.id}`} className="flex items-center gap-1.5 rounded-lg bg-[#E5A93C] px-3 py-1.5 text-xs font-semibold text-[#15407A] disabled:opacity-60">
              {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />} Guardar legenda
            </button>
          )}
          <button onClick={remove} data-testid={`nc-delete-${item.id}`} className="ml-auto flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-500 hover:border-red-200 hover:bg-red-50 hover:text-red-600">
            <Trash2 className="h-3.5 w-3.5" /> Eliminar
          </button>
        </div>
      </div>
    </div>
  );
}

export default function NonConformities({ match }) {
  const [items, setItems] = useState(match.nonconformities || []);
  const [files, setFiles] = useState([]);
  const [caption, setCaption] = useState("");
  const [adding, setAdding] = useState(false);
  const inputRef = useRef(null);
  const galleryRef = useRef(null);
  const previews = useMemo(() => files.map((f) => URL.createObjectURL(f)), [files]);
  useEffect(() => {
    return () => {
      previews.forEach((u) => URL.revokeObjectURL(u));
    };
  }, [previews]);

  const pick = (e) => {
    const chosen = Array.from(e.target.files || []);
    e.target.value = "";
    if (files.length + chosen.length > MAX) toast.error(`Máximo de ${MAX} fotos por não conformidade`);
    setFiles((l) => [...l, ...chosen].slice(0, MAX));
  };
  const unpick = (i) => setFiles((l) => l.filter((_, j) => j !== i));

  const add = async () => {
    if (!files.length) return toast.error("Tira ou escolhe pelo menos uma foto");
    if (!caption.trim()) return toast.error("Escreve a legenda da não conformidade");
    setAdding(true);
    try {
      const fd = new FormData();
      files.forEach((f) => fd.append("files", f));
      fd.append("caption", caption);
      const { data } = await api.post(`/matches/${match.id}/nonconformities`, fd);
      setItems((l) => [...l, data]);
      match.nonconformities = [...(match.nonconformities || []), data];
      setFiles([]);
      setCaption("");
      toast.success("Não conformidade registada");
    } catch (err) {
      toast.error(apiError(err));
    } finally {
      setAdding(false);
    }
  };

  const onRemoved = (id) => {
    setItems((l) => l.filter((x) => x.id !== id));
    match.nonconformities = (match.nonconformities || []).filter((x) => x.id !== id);
  };

  return (
    <div data-testid="section-nonconformities" className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm sm:p-6">
      <div className="mb-4 flex items-center gap-3 border-b border-slate-100 pb-3">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-red-50 text-red-600">
          <AlertTriangle className="h-5 w-5" />
        </span>
        <h3 className="font-heading text-base font-bold text-[#15407A] sm:text-lg">Não conformidades</h3>
        {items.length > 0 && (
          <span data-testid="nc-count" className="ml-auto rounded-full bg-red-100 px-2.5 py-0.5 text-xs font-semibold text-red-700">{items.length}</span>
        )}
      </div>
      <p className="mb-4 text-sm text-slate-500">
        Encontraste algum problema ao preparar o material? (bola furada, colete em mau estado, falta de cartão de atleta ou staff…) Tira uma foto e descreve-o na legenda.
      </p>

      <div className="space-y-3">
        {items.length === 0 && (
          <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-5 text-center text-sm text-slate-500">
            Sem não conformidades registadas.
          </div>
        )}
        {items.map((it) => (
          <NcItem key={it.id} matchId={match.id} item={it} onRemoved={onRemoved} />
        ))}
      </div>

      <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-3">
        <div className="flex flex-col gap-3 sm:flex-row">
          <div className="flex w-full shrink-0 flex-col gap-2 sm:w-40">
            <div data-testid="nc-photo-preview" className="grid h-24 grid-cols-3 gap-1 rounded-lg border border-dashed border-slate-300 bg-white p-1">
              {Array.from({ length: MAX }).map((_, i) =>
                previews[i] ? (
                  <div key={i} className="relative">
                    <img src={previews[i]} alt={`Foto ${i + 1}`} className="h-full w-full rounded object-cover" />
                    <button type="button" data-testid={`nc-unpick-${i}`} onClick={() => unpick(i)} className="absolute right-0.5 top-0.5 grid h-5 w-5 place-items-center rounded-full bg-black/60 text-white">
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                ) : (
                  <div key={i} className="grid place-items-center rounded bg-slate-50 text-[10px] text-slate-400">{i + 1}</div>
                )
              )}
            </div>
            <p data-testid="nc-photo-count" className="text-center text-[11px] text-slate-500">{files.length}/{MAX} fotos</p>
            <div className="grid grid-cols-2 gap-2">
              <button type="button" data-testid="nc-camera-btn" disabled={files.length >= MAX} onClick={() => inputRef.current?.click()} className="flex flex-col items-center gap-0.5 rounded-lg border border-slate-200 bg-white py-1.5 text-[11px] font-medium text-[#0F3875] transition-colors hover:border-[#E5A93C] disabled:opacity-40">
                <Camera className="h-4 w-4" /> Câmara
              </button>
              <button type="button" data-testid="nc-gallery-btn" disabled={files.length >= MAX} onClick={() => galleryRef.current?.click()} className="flex flex-col items-center gap-0.5 rounded-lg border border-slate-200 bg-white py-1.5 text-[11px] font-medium text-[#0F3875] transition-colors hover:border-[#E5A93C] disabled:opacity-40">
                <ImageUp className="h-4 w-4" /> Carregar
              </button>
            </div>
            <input ref={inputRef} data-testid="nc-photo-input" type="file" accept="image/*" capture="environment" className="hidden" onChange={pick} />
            <input ref={galleryRef} data-testid="nc-gallery-input" type="file" accept="image/*" multiple className="hidden" onChange={pick} />
          </div>
          <textarea
            data-testid="nc-new-caption"
            rows={4}
            className={inputCls}
            placeholder="Legenda — ex.: Bola nº 3 furada; colete do nº 7 rasgado; falta cartão do atleta Augusto Jaramillo"
            value={caption}
            onChange={(e) => setCaption(e.target.value)}
          />
        </div>
        <button onClick={add} disabled={adding} data-testid="nc-add-btn" className="mt-3 flex items-center gap-2 rounded-lg bg-[#E5A93C] px-5 py-2.5 text-sm font-semibold text-[#15407A] hover:bg-[#d97706] disabled:opacity-60">
          {adding ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />} Registar não conformidade
        </button>
      </div>
    </div>
  );
}
