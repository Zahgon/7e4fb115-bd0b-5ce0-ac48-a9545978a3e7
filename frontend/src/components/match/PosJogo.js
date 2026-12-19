import { useState } from "react";
import { toast } from "sonner";
import { apiError } from "@/lib/api";
import FileField from "@/components/FileField";
import FanBehavior from "@/components/match/FanBehavior";
import { Save, Loader2, FileCheck2, Video, ClipboardList } from "lucide-react";

const inputCls =
  "w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-[#E5A93C]";

export default function PosJogo({ match, update, uploadFile, removeFile }) {
  const home = match.home_away === "home";
  const [form, setForm] = useState({
    result_us: match.result_us ?? "",
    result_them: match.result_them ?? "",
    video_link: match.video_link || "",
    notes: match.notes || "",
  });
  const [saving, setSaving] = useState(false);

  const save = async () => {
    setSaving(true);
    try {
      await update({
        result_us: form.result_us === "" ? null : Number(form.result_us),
        result_them: form.result_them === "" ? null : Number(form.result_them),
        video_link: form.video_link,
        notes: form.notes,
      });
      toast.success("Resultado guardado");
    } catch (err) {
      toast.error(apiError(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm sm:p-6">
        <h3 className="mb-4 text-lg font-semibold text-slate-900">Resultado final</h3>
        <div className="flex items-center justify-center gap-4">
          <div className="text-center">
            <p className="mb-2 font-condensed text-lg font-bold uppercase text-slate-700">
              {home ? "SC Corral" : match.opponent}
            </p>
            <input
              data-testid="result-us"
              type="number"
              min="0"
              className="h-20 w-24 rounded-xl border-2 border-slate-200 text-center text-4xl font-bold text-[#0F3875] outline-none focus:border-[#E5A93C]"
              value={form.result_us}
              onChange={(e) => setForm({ ...form, result_us: e.target.value })}
            />
          </div>
          <span className="text-3xl font-bold text-slate-300">:</span>
          <div className="text-center">
            <p className="mb-2 font-condensed text-lg font-bold uppercase text-slate-700">
              {home ? match.opponent : "SC Corral"}
            </p>
            <input
              data-testid="result-them"
              type="number"
              min="0"
              className="h-20 w-24 rounded-xl border-2 border-slate-200 text-center text-4xl font-bold text-[#0F3875] outline-none focus:border-[#E5A93C]"
              value={form.result_them}
              onChange={(e) => setForm({ ...form, result_them: e.target.value })}
            />
          </div>
        </div>

        <div className="mt-6">
          <label className="mb-1 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-500">
            <Video className="h-4 w-4" /> Link do vídeo do jogo
          </label>
          <input
            data-testid="video-link"
            className={inputCls}
            placeholder="https://veo.co/... ou YouTube"
            value={form.video_link}
            onChange={(e) => setForm({ ...form, video_link: e.target.value })}
          />
          {form.video_link && (
            <a href={form.video_link} target="_blank" rel="noreferrer" className="mt-1 inline-block text-sm text-[#0F3875] underline">
              Abrir vídeo
            </a>
          )}
        </div>

        <button
          onClick={save}
          disabled={saving}
          data-testid="save-pos-btn"
          className="mt-5 flex items-center gap-2 rounded-lg bg-[#0F3875] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#15407A] disabled:opacity-60"
        >
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
          Guardar
        </button>
      </div>

      <FanBehavior match={match} update={update} />

      <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm sm:p-6">
        <div className="mb-4 flex items-center gap-2">
          <FileCheck2 className="h-5 w-5 text-[#0F3875]" />
          <h3 className="text-lg font-semibold text-slate-900">Ficha de jogo assinada</h3>
        </div>
        <p className="mb-3 text-sm text-slate-500">Anexa a ficha de jogo assinada pelo árbitro (imagem ou PDF).</p>
        <FileField
          files={match.matchsheet || []}
          onUpload={(f) => uploadFile("matchsheet", f)}
          onRemove={(id) => removeFile("matchsheet", id)}
          testid="upload-matchsheet"
        />
      </div>

      <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm sm:p-6">
        <div className="mb-2 flex items-center gap-2">
          <ClipboardList className="h-5 w-5 text-[#0F3875]" />
          <h3 className="text-lg font-semibold text-slate-900">Observações</h3>
        </div>
        <p className="mb-3 text-sm text-slate-500">
          Notas do Team Manager. Aparecem no final do relatório PDF.
        </p>
        <textarea
          data-testid="obs-notes"
          rows={4}
          className={inputCls}
          placeholder="Escreve aqui as tuas observações sobre o jogo..."
          value={form.notes}
          onChange={(e) => setForm({ ...form, notes: e.target.value })}
        />
        <button
          onClick={save}
          disabled={saving}
          data-testid="save-obs-btn"
          className="mt-4 flex items-center gap-2 rounded-lg bg-[#0F3875] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#15407A] disabled:opacity-60"
        >
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
          Guardar observações
        </button>
      </div>
    </div>
  );
}
