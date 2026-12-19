import { useEffect, useState, useCallback } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { api, apiError, fileUrl, reportUrl } from "@/lib/api";
import { sharePdf as sharePdfFile } from "@/lib/share";
import { toast } from "sonner";
import { ArrowLeft, Home, Plane, Loader2, Trash2, ListChecks, Mail, Flag, Shield, Upload, Trophy, Save, Pencil, X, FileDown, Share2 } from "lucide-react";
import { PROVA_TYPES } from "@/lib/constants";
import PreJogo from "@/components/match/PreJogo";
import Jogo from "@/components/match/Jogo";
import PosJogo from "@/components/match/PosJogo";

const TABS = [
  { id: "pre", label: "Pré-jogo", icon: Mail, bg: "#dbeafe", accent: "#1d4ed8" },
  { id: "jogo", label: "Jogo", icon: ListChecks, bg: "#dcfce7", accent: "#15803d" },
  { id: "pos", label: "Pós-jogo", icon: Flag, bg: "#fde9c4", accent: "#b45309" },
];

export default function MatchDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [match, setMatch] = useState(null);
  const [tab, setTab] = useState("pre");
  const current = TABS.find((t) => t.id === tab);
  useEffect(() => {
    document.documentElement.style.setProperty("--page-bg", current.bg);
    return () => {
      document.documentElement.style.removeProperty("--page-bg");
    };
  }, [current.bg]);
  const [logoBusy, setLogoBusy] = useState(false);
  const [competitions, setCompetitions] = useState([]);
  const [editOpen, setEditOpen] = useState(false);
  const [sharing, setSharing] = useState(false);

  const shareReport = async () => {
    setSharing(true);
    try {
      const safe = (match.opponent || "jogo").replace(/[^\w\s-]/g, "").trim().replace(/\s+/g, "_") || "jogo";
      const label = match.is_concentration
        ? `Concentração · ${match.opponent}`
        : match.home_away === "home"
        ? `SC Corral vs ${match.opponent || "Adversário"}`
        : `${match.opponent || "Adversário"} vs SC Corral`;
      await sharePdfFile({
        url: reportUrl(match.id),
        filename: `relatorio_${safe}.pdf`,
        title: "Relatório de jogo",
        text: `Relatório · ${label}`,
        downloadMsg: "Relatório transferido.",
        errorMsg: "Não foi possível gerar o relatório.",
      });
    } finally {
      setSharing(false);
    }
  };

  const fetchMatch = useCallback(async () => {
    try {
      const { data } = await api.get(`/matches/${id}`);
      setMatch(data);
    } catch (err) {
      toast.error(apiError(err));
      navigate("/");
    }
  }, [id, navigate]);

  useEffect(() => {
    fetchMatch();
  }, [fetchMatch]);

  useEffect(() => {
    api.get("/competitions").then((r) => setCompetitions(r.data)).catch(() => {});
  }, []);

  const update = async (patch) => {
    const { data } = await api.put(`/matches/${id}`, patch);
    setMatch(data);
    return data;
  };

  const uploadFile = async (field, file) => {
    const fd = new FormData();
    fd.append("file", file);
    await api.post(`/matches/${id}/files?field=${field}`, fd);
    await fetchMatch();
    toast.success("Ficheiro carregado");
  };

  const removeFile = async (field, fileId) => {
    await api.delete(`/matches/${id}/files/${fileId}?field=${field}`);
    await fetchMatch();
  };

  const updateLogo = async (file) => {
    if (!match.opponent?.trim()) {
      toast.error("Define primeiro o nome do adversário");
      return;
    }
    setLogoBusy(true);
    try {
      const fd = new FormData();
      fd.append("name", match.opponent.trim());
      fd.append("file", file);
      const { data: team } = await api.post("/teams", fd);
      await update({ opponent_logo: team.logo });
      toast.success("Logótipo atualizado em todos os jogos deste clube");
    } catch (e) {
      toast.error(apiError(e));
    } finally {
      setLogoBusy(false);
    }
  };

  const removeMatch = async () => {
    if (!window.confirm("Eliminar este jogo e os registos associados?")) return;
    await api.delete(`/matches/${id}`);
    toast.success("Jogo eliminado");
    navigate("/");
  };

  if (!match)
    return (
      <div className="flex h-64 items-center justify-center">
        <Loader2 className="h-7 w-7 animate-spin text-[#0F3875]" />
      </div>
    );

  const home = match.home_away === "home";

  return (
    <div className="space-y-6">
      <button
        onClick={() => navigate("/")}
        className="flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-900"
      >
        <ArrowLeft className="h-4 w-4" /> Voltar aos jogos
      </button>

      {/* Match header — hero */}
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#15407A] via-[#15407A] to-[#0F3875] p-5 text-white shadow-lg sm:p-6">
        <span className="absolute inset-x-0 top-0 h-1 bg-[#E5A93C]" />
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-4">
            <label
              className="group relative grid h-16 w-16 shrink-0 cursor-pointer place-items-center overflow-hidden rounded-xl border border-white/15 bg-white/10 ring-1 ring-[#E5A93C]/30"
              data-testid="match-logo-edit"
              title="Carregar / trocar logótipo do adversário"
            >
              {match.opponent_logo ? (
                <img
                  src={fileUrl(match.opponent_logo.id)}
                  alt={match.opponent}
                  className="h-full w-full object-contain"
                />
              ) : (
                <Shield className="h-7 w-7 text-white/40" />
              )}
              <span className="absolute inset-0 hidden place-items-center bg-black/55 text-white group-hover:grid">
                {logoBusy ? <Loader2 className="h-5 w-5 animate-spin" /> : <Upload className="h-5 w-5" />}
              </span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/*"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  e.target.value = "";
                  if (f) updateLogo(f);
                }}
              />
            </label>
            <div className="min-w-0">
            <div className="mb-2 flex flex-wrap items-center gap-1.5">
              <span
                className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${
                  home ? "bg-blue-400/20 text-blue-100 ring-1 ring-blue-300/30" : "bg-amber-400/20 text-amber-100 ring-1 ring-amber-300/30"
                }`}
              >
                {home ? <Home className="h-3.5 w-3.5" /> : <Plane className="h-3.5 w-3.5" />}
                {home ? "Em Casa" : "Fora"}
              </span>
              <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${match.official ? "bg-[#E5A93C] text-[#15407A]" : "bg-white/15 text-white/80"}`}>
                {match.official ? "Oficial" : "Preparação"}
              </span>
              <span className="rounded-full bg-emerald-400/20 px-2.5 py-1 text-xs font-semibold text-emerald-100 ring-1 ring-emerald-300/30">
                {match.escalao}
              </span>
              {match.source === "fpf" && (
                <span data-testid="match-fpf-badge" className="rounded-full bg-white/15 px-2.5 py-1 text-xs font-semibold text-[#E5A93C] ring-1 ring-[#E5A93C]/40">
                  Importado da FPF
                </span>
              )}
            </div>
            <h1 className="font-condensed text-2xl font-bold uppercase leading-tight text-white break-words sm:text-3xl sm:leading-none">
              {match.is_concentration ? (
                <>Concentração<span className="mx-2 text-[#E5A93C]">·</span>{match.opponent}</>
              ) : (
                <>
                  {home ? "SC Corral" : match.opponent}
                  <span className="mx-2 text-[#E5A93C]">vs</span>
                  {home ? match.opponent : "SC Corral"}
                </>
              )}
            </h1>
            <p className="mt-2 text-sm text-slate-300">
              {match.match_date ? new Date(match.match_date).toLocaleDateString("pt-PT", { weekday: "long", day: "2-digit", month: "long", year: "numeric" }) : "Data por definir"}
              {match.kickoff ? ` · ${match.kickoff}` : ""}
              {match.venue ? ` · ${match.venue}` : ""}
              {match.competition ? ` · ${match.competition}` : ""}
            </p>
          </div>
          </div>
          <div className="flex flex-col items-stretch gap-2">
            <button
              onClick={() => setEditOpen(true)}
              data-testid="edit-match-btn"
              className="flex items-center justify-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-3.5 py-2 text-sm font-semibold text-white transition-colors hover:bg-white/20"
            >
              <Pencil className="h-4 w-4" /> Editar
            </button>
            <a
              href={reportUrl(match.id)}
              target="_blank"
              rel="noreferrer"
              data-testid="report-pdf-btn"
              className="flex items-center justify-center gap-1.5 rounded-xl bg-[#E5A93C] px-3.5 py-2 text-sm font-bold text-[#15407A] shadow-sm transition-colors hover:bg-[#d97706]"
            >
              <FileDown className="h-4 w-4" /> Relatório PDF
            </a>
            <button
              onClick={shareReport}
              disabled={sharing}
              data-testid="share-report-btn"
              className="flex items-center justify-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-3.5 py-2 text-sm font-semibold text-white transition-colors hover:bg-white/20 disabled:opacity-60"
            >
              {sharing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Share2 className="h-4 w-4" />} Partilhar
            </button>
            <button
              onClick={removeMatch}
              data-testid="delete-match-btn"
              className="flex items-center justify-center gap-1.5 rounded-xl border border-white/20 px-3.5 py-2 text-sm text-red-200 transition-colors hover:bg-red-500/20"
            >
              <Trash2 className="h-4 w-4" /> Eliminar
            </button>
          </div>
        </div>
      </div>

      {/* Prova / Competição */}
      <ProvaEditor match={match} competitions={competitions} onSave={update} />

      {/* Tabs */}
      <div
        data-testid="match-tabs"
        style={{ backgroundColor: `${current.bg}e6` }}
        className="sticky top-16 z-30 -mx-4 flex gap-2 overflow-x-auto px-4 py-2.5 backdrop-blur-md transition-colors duration-300 sm:mx-0 sm:rounded-xl sm:px-2 no-scrollbar"
      >
        {TABS.map((t) => (
          <button
            key={t.id}
            data-testid={`tab-${t.id}`}
            onClick={() => setTab(t.id)}
            style={tab === t.id ? { backgroundColor: t.accent } : { borderLeft: `4px solid ${t.accent}` }}
            className={`flex shrink-0 items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition-all ${
              tab === t.id ? "text-white shadow-md" : "bg-white text-slate-600 shadow-sm hover:bg-slate-50"
            }`}
          >
            {t.icon && <t.icon className="h-4 w-4" />}
            {t.label}
          </button>
        ))}
      </div>

      <div>
        {tab === "pre" && (
          <PreJogo match={match} update={update} uploadFile={uploadFile} removeFile={removeFile} />
        )}
        {tab === "jogo" && <Jogo match={match} update={update} />}
        {tab === "pos" && (
          <PosJogo match={match} update={update} uploadFile={uploadFile} removeFile={removeFile} />
        )}
      </div>

      {editOpen && (
        <EditMatchDialog match={match} onClose={() => setEditOpen(false)} onSave={update} />
      )}
    </div>
  );
}

function EditMatchDialog({ match, onClose, onSave }) {
  const [form, setForm] = useState({
    opponent: match.opponent || "",
    home_away: match.home_away || "home",
    match_date: match.match_date || "",
    kickoff: match.kickoff || "",
    venue: match.venue || "",
    opponent_email: match.opponent_email || "",
  });
  const [saving, setSaving] = useState(false);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const inputCls = "w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-[#E5A93C]";

  const submit = async (e) => {
    e.preventDefault();
    if (!form.opponent.trim()) return toast.error("Indica o adversário");
    setSaving(true);
    try {
      await onSave({ ...form, opponent: form.opponent.trim() });
      toast.success("Jogo atualizado");
      onClose();
    } catch (err) {
      toast.error(apiError(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 p-4" onClick={onClose}>
      <form
        onClick={(e) => e.stopPropagation()}
        onSubmit={submit}
        className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-6"
        data-testid="edit-match-dialog"
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-xl font-bold text-slate-900">Editar jogo</h2>
          <button type="button" onClick={onClose} className="text-slate-400 hover:text-slate-700">
            <X className="h-5 w-5" />
          </button>
        </div>
        <p className="mb-4 text-sm text-slate-500">
          Atualiza os dados do jogo caso haja alterações de calendário, local ou logística.
        </p>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <EditLabel>Adversário</EditLabel>
            <input data-testid="edit-opponent" className={inputCls} value={form.opponent} onChange={set("opponent")} placeholder="Ex: SC Olvera B" />
          </div>
          <div>
            <EditLabel>Local</EditLabel>
            <select data-testid="edit-homeaway" className={inputCls} value={form.home_away} onChange={set("home_away")}>
              <option value="home">Casa</option>
              <option value="away">Fora</option>
            </select>
          </div>
          <div>
            <EditLabel>Estádio / Recinto</EditLabel>
            <input data-testid="edit-venue" className={inputCls} value={form.venue} onChange={set("venue")} placeholder="Estádio Silvano Tijerina" />
          </div>
          <div>
            <EditLabel>Data</EditLabel>
            <input data-testid="edit-date" type="date" className={inputCls} value={form.match_date} onChange={set("match_date")} />
          </div>
          <div>
            <EditLabel>Hora</EditLabel>
            <input data-testid="edit-kickoff" type="time" className={inputCls} value={form.kickoff} onChange={set("kickoff")} />
          </div>
          <div className="sm:col-span-2">
            <EditLabel>Email do adversário</EditLabel>
            <input data-testid="edit-opponent-email" type="email" className={inputCls} value={form.opponent_email} onChange={set("opponent_email")} placeholder="user_56539497@example.com" />
          </div>
        </div>
        <button
          type="submit"
          data-testid="save-edit-match-btn"
          disabled={saving}
          className="mt-6 flex w-full items-center justify-center gap-2 rounded-lg bg-[#0F3875] py-3 font-semibold text-white hover:bg-[#15407A] disabled:opacity-60"
        >
          {saving ? <Loader2 className="h-5 w-5 animate-spin" /> : <Save className="h-4 w-4" />}
          Guardar alterações
        </button>
      </form>
    </div>
  );
}

const EditLabel = ({ children }) => (
  <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-500">{children}</label>
);

function ProvaEditor({ match, competitions, onSave }) {
  const [official, setOfficial] = useState(match.official);
  const [ctype, setCtype] = useState(match.competition_type || "Campeonato");
  const [comp, setComp] = useState(match.competition || "");
  const [saving, setSaving] = useState(false);
  const inputCls = "w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-[#E5A93C]";

  const save = async () => {
    setSaving(true);
    try {
      await onSave({ official, competition: official ? comp : "", competition_type: official ? ctype : "" });
      toast.success("Prova atualizada");
    } catch (e) {
      toast.error(apiError(e));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm sm:p-6" data-testid="prova-editor">
      <div className="mb-4 flex items-center gap-2">
        <Trophy className="h-5 w-5 text-[#0F3875]" />
        <h3 className="text-lg font-semibold text-slate-900">Prova</h3>
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
        <div>
          <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-500">Família</label>
          <select data-testid="prova-family" className={inputCls} value={official ? "1" : "0"} onChange={(e) => setOfficial(e.target.value === "1")}>
            <option value="1">Oficial</option>
            <option value="0">Preparação / Treino</option>
          </select>
        </div>
        {official && (
          <>
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-500">Tipo de prova</label>
              <select data-testid="prova-type" className={inputCls} value={ctype} onChange={(e) => setCtype(e.target.value)}>
                {PROVA_TYPES.map((t) => (
                  <option key={t} value={t}>{t}</option>
                ))}
              </select>
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-500">Prova / Competição</label>
              <input list="prova-list-detail" data-testid="prova-name" className={inputCls} value={comp} onChange={(e) => setComp(e.target.value)} placeholder="Ex: Liga 3 · Taça de Portugal" />
              <datalist id="prova-list-detail">
                {competitions?.map((c) => (
                  <option key={c.id} value={c.name} />
                ))}
              </datalist>
            </div>
          </>
        )}
      </div>
      <button onClick={save} disabled={saving} data-testid="save-prova-btn" className="mt-4 flex items-center gap-2 rounded-lg bg-[#0F3875] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#15407A] disabled:opacity-60">
        {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
        Guardar prova
      </button>
    </div>
  );
}
