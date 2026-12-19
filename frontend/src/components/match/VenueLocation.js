import { useState } from "react";
import { toast } from "sonner";
import { apiError } from "@/lib/api";
import { MapPin, Share2, Copy, ExternalLink, Save, Loader2 } from "lucide-react";

const inputCls =
  "w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-[#E5A93C] focus:ring-2 focus:ring-[#E5A93C]/30";

const locality = (address) => {
  const parts = (address || "").split(",").map((p) => p.trim()).filter(Boolean);
  if (!parts.length) return "";
  const words = parts[parts.length - 1].replace(/\d{4}-\d{3}/g, " ").split(/\s+/).filter(Boolean);
  return words.filter((w, i) => words.indexOf(w) === i).join(" ");
};

export const defaultVenueQuery = (match) =>
  [match.venue, locality(match.opponent_address)].filter(Boolean).join(", ") || match.opponent_address || "";

export const mapsUrl = (q) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`;

export default function VenueLocation({ match, update }) {
  const [query, setQuery] = useState(match.venue_address || defaultVenueQuery(match));
  const [saving, setSaving] = useState(false);
  const url = mapsUrl(query);
  const date = match.match_date ? new Date(`${match.match_date}T00:00:00`).toLocaleDateString("pt-PT", { weekday: "long", day: "numeric", month: "long" }) : "";
  const message = `Jogo ${match.escalao} · ${match.opponent} vs SC Corral${date ? ` · ${date}` : ""}${match.kickoff ? ` às ${match.kickoff}` : ""}\nLocal: ${match.venue || query}\n${url}`;

  const save = async () => {
    setSaving(true);
    try {
      await update({ venue_address: query.trim() });
      toast.success("Localização guardada");
    } catch (err) {
      toast.error(apiError(err));
    } finally {
      setSaving(false);
    }
  };

  const share = async () => {
    if (navigator.share) {
      try {
        await navigator.share({ title: "Local do jogo", text: message });
        return;
      } catch (e) {
        if (e?.name === "AbortError") return;
      }
    }
    await navigator.clipboard.writeText(message);
    toast.success("Mensagem com o link copiada");
  };

  const copy = async () => {
    await navigator.clipboard.writeText(url);
    toast.success("Link copiado");
  };

  const btn = "flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-semibold transition-colors";
  return (
    <div data-testid="venue-location" className="mb-4 rounded-xl border border-slate-200 bg-slate-50 p-4">
      <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-500">
        <MapPin className="h-4 w-4 text-[#0F3875]" /> Localização do campo
      </p>
      <div className="flex flex-col gap-2 sm:flex-row">
        <input data-testid="venue-query" className={inputCls} value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Nome do campo e localidade" />
        <button data-testid="venue-save" onClick={save} disabled={saving} className={`${btn} shrink-0 justify-center border border-slate-200 bg-white text-slate-700 hover:border-[#E5A93C]`}>
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} Guardar
        </button>
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        <a data-testid="venue-open-map" href={url} target="_blank" rel="noreferrer" className={`${btn} bg-[#0F3875] text-white hover:bg-[#15407A]`}>
          <ExternalLink className="h-4 w-4" /> Abrir no mapa
        </a>
        <button data-testid="venue-share" onClick={share} className={`${btn} bg-[#E5A93C] text-[#15407A] hover:bg-[#d97706]`}>
          <Share2 className="h-4 w-4" /> Partilhar com os pais
        </button>
        <a data-testid="venue-whatsapp" href={`https://wa.me/?text=${encodeURIComponent(message)}`} target="_blank" rel="noreferrer" className={`${btn} bg-emerald-600 text-white hover:bg-emerald-700`}>
          WhatsApp
        </a>
        <button data-testid="venue-copy" onClick={copy} className={`${btn} border border-slate-200 bg-white text-slate-700 hover:border-[#E5A93C]`}>
          <Copy className="h-4 w-4" /> Copiar link
        </button>
      </div>
    </div>
  );
}
