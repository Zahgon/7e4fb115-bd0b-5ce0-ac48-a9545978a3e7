import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { api, apiError, eur, fileUrl } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { COORD, MATCH_ESCALOES, isCoordUser, currentSeason, escalaoColor } from "@/lib/constants";
import { toast } from "sonner";
import {
  Plus,
  Home,
  Plane,
  ChevronRight,
  Loader2,
  CalendarDays,
  Trophy,
  Flag,
  ShieldCheck,
  Archive,
  X,
  Shield,
  Upload,
} from "lucide-react";
import { CHECKLIST_KEYS } from "@/lib/constants";

const emptyForm = {
  opponent: "",
  home_away: "home",
  competition: "",
  match_date: "",
  kickoff: "",
  venue: "",
  opponent_email: "",
  season: currentSeason(),
  official: true,
  escalao: "U17",
  competition_type: "Campeonato",
};

function fmtDate(d) {
  if (!d) return "Data por definir";
  try {
    return new Date(d).toLocaleDateString("pt-PT", { weekday: "short", day: "2-digit", month: "short" });
  } catch {
    return d;
  }
}

function isPast(m) {
  if (!m.match_date) return false;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return new Date(m.match_date) < today;
}

function checklistProgress(m) {
  const cl = m.checklist || {};
  const done = CHECKLIST_KEYS.filter((k) => cl[k]).length;
  return Math.round((done / CHECKLIST_KEYS.length) * 100);
}

export default function Dashboard() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const isCoord = isCoordUser(user) || user?.escalao === COORD;

  const [matches, setMatches] = useState(null);
  const [teams, setTeams] = useState([]);
  const [competitions, setCompetitions] = useState([]);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);
  const [view, setView] = useState("active"); // active | archive
  const [escFilter, setEscFilter] = useState("all");

  const load = async () => {
    try {
      const [m, t, c] = await Promise.all([
        api.get("/matches"),
        api.get("/teams"),
        api.get("/competitions"),
      ]);
      setMatches(m.data);
      setTeams(t.data);
      setCompetitions(c.data);
    } catch (err) {
      toast.error(apiError(err));
      setMatches([]);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const createMatch = async (e, logoInfo = {}) => {
    e.preventDefault();
    if (!form.opponent.trim()) return toast.error("Indica o adversário");
    setSaving(true);
    try {
      let opponent_logo = logoInfo.existingLogo || null;
      if (logoInfo.logoFile) {
        const fd = new FormData();
        fd.append("name", form.opponent.trim());
        if (form.opponent_email) fd.append("email", form.opponent_email);
        fd.append("file", logoInfo.logoFile);
        const { data: team } = await api.post("/teams", fd);
        opponent_logo = team.logo || null;
      }
      const { data } = await api.post("/matches", { ...form, opponent_logo });
      toast.success("Jogo criado");
      setOpen(false);
      setForm(emptyForm);
      navigate(`/jogos/${data.id}`);
    } catch (err) {
      toast.error(apiError(err));
    } finally {
      setSaving(false);
    }
  };

  const escFiltered = useMemo(() => {
    if (!matches) return [];
    return isCoord && escFilter !== "all"
      ? matches.filter((m) => m.escalao === escFilter)
      : matches;
  }, [matches, isCoord, escFilter]);

  const playedCount = escFiltered.filter((m) => m.result_us != null && m.result_them != null).length;
  const officialCount = escFiltered.filter((m) => m.official).length;
  const nextMatch = escFiltered
    .filter((m) => !isPast(m) && m.match_date)
    .sort((a, b) => a.match_date.localeCompare(b.match_date))[0];

  const active = escFiltered.filter((m) => !isPast(m));
  const archive = escFiltered.filter((m) => isPast(m));
  const shown = view === "active" ? active : archive;

  if (matches === null)
    return (
      <div className="flex h-64 items-center justify-center">
        <Loader2 className="h-7 w-7 animate-spin text-[#0F3875]" />
      </div>
    );

  return (
    <div className="space-y-7">
      {/* Summary */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <SummaryCard icon={CalendarDays} label="Jogos na época" value={escFiltered.length} tint="bg-[#0F3875]" />
        <SummaryCard icon={Trophy} label="Jogos oficiais" value={officialCount} tint="bg-[#15407A]" />
        <SummaryCard
          icon={ShieldCheck}
          label="Próximo jogo"
          value={nextMatch ? nextMatch.opponent || "—" : "—"}
          sub={nextMatch ? fmtDate(nextMatch.match_date) : "Sem jogos marcados"}
          tint="bg-emerald-600"
        />
        <SummaryCard icon={Flag} label="Jogos disputados" value={playedCount} tint="bg-[#E5A93C]" dark />
      </div>

      {/* Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white p-3 shadow-sm">
        <div className="flex flex-wrap items-center gap-2">
          <Segment
            options={[
              { id: "active", label: `Ativos (${active.length})`, icon: CalendarDays },
              { id: "archive", label: `Arquivo (${archive.length})`, icon: Archive },
            ]}
            value={view}
            onChange={setView}
          />
          {isCoord && (
            <select
              data-testid="escalao-filter"
              value={escFilter}
              onChange={(e) => setEscFilter(e.target.value)}
              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 outline-none focus:border-[#E5A93C]"
            >
              <option value="all">Todos os escalões</option>
              {MATCH_ESCALOES.map((x) => (
                <option key={x} value={x}>{x}</option>
              ))}
            </select>
          )}
        </div>
        <button
          onClick={() => {
            setForm({ ...emptyForm, escalao: isCoord ? (escFilter !== "all" ? escFilter : "U17") : user?.escalao });
            setOpen(true);
          }}
          data-testid="add-match-btn"
          className="flex items-center gap-2 rounded-xl bg-[#E5A93C] px-4 py-2.5 text-sm font-bold text-[#15407A] shadow-sm transition-colors hover:bg-[#d97706]"
        >
          <Plus className="h-4 w-4" /> Novo Jogo
        </button>
      </div>

      <div>
        <p className="text-xs font-extrabold uppercase tracking-widest text-[#E5A93C]">Época {emptyForm.season}</p>
        <h1 className="font-condensed text-3xl font-bold uppercase tracking-wide text-slate-900">
          {view === "active" ? "Jogos da Época" : "Arquivo de Jogos"}
        </h1>
      </div>

      {shown.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center">
          <CalendarDays className="mx-auto mb-3 h-10 w-10 text-slate-300" />
          <p className="text-slate-500">
            {view === "active" ? "Sem jogos ativos. Cria um novo jogo." : "Ainda não há jogos no arquivo."}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:gap-5 md:grid-cols-2 lg:grid-cols-3">
          {shown.map((m) => (
            <button
              key={m.id}
              data-testid={`match-card-${m.id}`}
              onClick={() => navigate(`/jogos/${m.id}`)}
              style={isCoord ? { borderColor: escalaoColor(m.escalao), borderWidth: 2 } : undefined}
              className="group relative flex flex-col overflow-hidden rounded-2xl border border-slate-200/80 bg-white p-5 pl-6 text-left shadow-sm transition-all hover:-translate-y-0.5 hover:border-[#E5A93C] hover:shadow-lg"
            >
              {isCoord ? (
                <span className="absolute inset-y-0 left-0 w-1.5" style={{ backgroundColor: escalaoColor(m.escalao) }} />
              ) : (
                <span className="absolute inset-y-0 left-0 w-1.5 bg-gradient-to-b from-[#0F3875] to-[#15407A] transition-colors group-hover:from-[#E5A93C] group-hover:to-[#E5A93C]" />
              )}
              <div className="mb-3 flex items-center justify-between">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold ${
                      m.home_away === "home" ? "border-blue-200 bg-blue-50 text-blue-700" : "border-amber-200 bg-amber-50 text-amber-800"
                    }`}
                  >
                    {m.home_away === "home" ? <Home className="h-3.5 w-3.5" /> : <Plane className="h-3.5 w-3.5" />}
                    {m.home_away === "home" ? "Casa" : "Fora"}
                  </span>
                  <span className={`rounded-full px-2 py-1 text-xs font-semibold ${m.official ? "bg-[#0F3875]/10 text-[#0F3875]" : "bg-slate-100 text-slate-500"}`}>
                    {m.official ? "Oficial" : "Preparação"}
                  </span>
                  {isCoord && (
                    <span
                      data-testid={`escalao-badge-${m.id}`}
                      className="rounded-full px-2 py-1 text-xs font-bold text-white"
                      style={{ backgroundColor: escalaoColor(m.escalao) }}
                    >
                      {m.escalao}
                    </span>
                  )}
                  {m.source === "fpf" && (
                    <span data-testid={`fpf-badge-${m.id}`} className="rounded-full bg-[#E5A93C]/15 px-2 py-1 text-xs font-semibold text-[#9a6a12]">
                      FPF
                    </span>
                  )}
                </div>
                <ChevronRight className="h-5 w-5 text-slate-300 transition-transform group-hover:translate-x-0.5 group-hover:text-[#E5A93C]" />
              </div>
              <div className="flex items-center gap-3">
                {m.opponent_logo ? (
                  <img src={fileUrl(m.opponent_logo.id)} alt={m.opponent} className="h-11 w-11 shrink-0 rounded-lg object-contain ring-1 ring-slate-200" />
                ) : (
                  <div className="grid h-11 w-11 shrink-0 place-items-center rounded-lg bg-slate-50 ring-1 ring-slate-200">
                    <Shield className="h-6 w-6 text-slate-300" />
                  </div>
                )}
                <p className="font-condensed text-xl font-bold uppercase leading-tight text-slate-900">
                  {m.is_concentration ? (
                    <>Concentração<span className="mx-1.5 text-slate-400">·</span>{m.opponent}</>
                  ) : (
                    <>
                      {m.home_away === "home" ? "SC Corral" : m.opponent || "Adversário"}
                      <span className="mx-1.5 text-slate-400">vs</span>
                      {m.home_away === "home" ? m.opponent || "Adversário" : "SC Corral"}
                    </>
                  )}
                </p>
              </div>
              <p className="mt-2.5 flex items-center gap-1.5 text-sm text-slate-500">
                <CalendarDays className="h-3.5 w-3.5 text-slate-400" />
                {fmtDate(m.match_date)}
                {m.kickoff ? ` · ${m.kickoff}` : ""}
                {m.competition ? ` · ${m.competition}` : ""}
              </p>
              {m.result_us != null && m.result_them != null && (
                <p data-testid={`match-score-${m.id}`} className="mt-1 text-sm font-bold text-[#0F3875]">
                  Resultado: {m.home_away === "home" ? `${m.result_us} - ${m.result_them}` : `${m.result_them} - ${m.result_us}`}
                </p>
              )}
              <div className="mt-4 border-t border-slate-100 pt-3">
                <div className="mb-1.5 flex items-center justify-between text-[11px] font-semibold text-slate-400">
                  <span className="uppercase tracking-wider">Checklist</span>
                  <span className="text-[#0F3875]">{checklistProgress(m)}%</span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                  <div className="h-full rounded-full bg-[#E5A93C] transition-all" style={{ width: `${checklistProgress(m)}%` }} />
                </div>
              </div>
            </button>
          ))}
        </div>
      )}

      {open && (
        <MatchDialog
          form={form}
          setForm={setForm}
          onClose={() => setOpen(false)}
          onSubmit={createMatch}
          saving={saving}
          teams={teams}
          competitions={competitions}
          isCoord={isCoord}
        />
      )}
    </div>
  );
}

function Segment({ options, value, onChange }) {
  return (
    <div className="inline-flex rounded-lg border border-slate-200 bg-white p-1">
      {options.map((o) => (
        <button
          key={o.id}
          data-testid={`segment-${o.id}`}
          onClick={() => onChange(o.id)}
          className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
            value === o.id ? "bg-[#0F3875] text-white" : "text-slate-500 hover:text-slate-800"
          }`}
        >
          {o.icon && <o.icon className="h-3.5 w-3.5" />}
          {o.label}
        </button>
      ))}
    </div>
  );
}

function SummaryCard({ icon: Icon, label, value, sub, tint, dark }) {
  return (
    <div className="flex items-center gap-3.5 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm transition-shadow hover:shadow-md sm:p-5">
      <div className={`grid h-12 w-12 shrink-0 place-items-center rounded-xl ${tint} shadow-inner`}>
        <Icon className={`h-6 w-6 ${dark ? "text-[#15407A]" : "text-white"}`} />
      </div>
      <div className="min-w-0">
        <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400">{label}</p>
        <p className="truncate text-lg font-bold leading-tight text-slate-900 sm:text-xl">{value}</p>
        {sub && <p className="truncate text-xs text-slate-500">{sub}</p>}
      </div>
    </div>
  );
}

function MatchDialog({ form, setForm, onClose, onSubmit, saving, teams, competitions, isCoord }) {
  const [logoFile, setLogoFile] = useState(null);
  const [preview, setPreview] = useState(null);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const inputCls = "w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-[#E5A93C]";

  const nameKey = form.opponent.trim().toLowerCase();
  const existingTeam = teams?.find((t) => t.name_key === nameKey || (t.name || "").toLowerCase() === nameKey);
  const existingLogo = !logoFile ? existingTeam?.logo || null : null;
  const shownLogo = preview || (existingLogo ? fileUrl(existingLogo.id) : null);

  useEffect(() => {
    if (existingTeam?.email && !form.opponent_email) {
      setForm((f) => ({ ...f, opponent_email: existingTeam.email }));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [existingTeam?.email]);

  const onLogo = (e) => {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    setLogoFile(f);
    setPreview(URL.createObjectURL(f));
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 p-4" onClick={onClose}>
      <form
        onClick={(e) => e.stopPropagation()}
        onSubmit={(e) => onSubmit(e, { logoFile, existingLogo })}
        className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-6"
        data-testid="match-dialog"
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-xl font-bold text-slate-900">Novo Jogo</h2>
          <button type="button" onClick={onClose} className="text-slate-400 hover:text-slate-700">
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <Label>Adversário</Label>
            <input data-testid="match-opponent" className={inputCls} value={form.opponent} onChange={set("opponent")} placeholder="Ex: SC Olvera B" />
          </div>

          <div className="sm:col-span-2">
            <Label>Logótipo da equipa adversária (JPEG/PNG)</Label>
            <div className="flex items-center gap-4 rounded-lg border border-slate-200 bg-slate-50 p-3">
              <div className="grid h-16 w-16 shrink-0 place-items-center overflow-hidden rounded-lg border border-slate-200 bg-white">
                {shownLogo ? <img src={shownLogo} alt="logo" className="h-full w-full object-contain" /> : <Shield className="h-7 w-7 text-slate-300" />}
              </div>
              <div className="min-w-0">
                <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-[#0F3875] px-3 py-2 text-sm font-semibold text-white hover:bg-[#15407A]" data-testid="match-logo-upload">
                  <Upload className="h-4 w-4" />
                  {shownLogo ? "Trocar logótipo" : "Carregar logótipo"}
                  <input type="file" accept="image/jpeg,image/png,image/*" className="hidden" onChange={onLogo} />
                </label>
                <p className="mt-1 text-xs text-slate-500">
                  {existingTeam && !logoFile ? "Equipa já conhecida — dados associados ao logótipo." : "Fica associado a esta equipa para sempre."}
                </p>
              </div>
            </div>
          </div>

          {isCoord && (
            <div>
              <Label>Escalão</Label>
              <select data-testid="match-escalao" className={inputCls} value={form.escalao} onChange={set("escalao")}>
                {MATCH_ESCALOES.map((x) => (
                  <option key={x} value={x}>{x}</option>
                ))}
              </select>
            </div>
          )}
          <div>
            <Label>Local</Label>
            <select data-testid="match-homeaway" className={inputCls} value={form.home_away} onChange={set("home_away")}>
              <option value="home">Casa</option>
              <option value="away">Fora</option>
            </select>
          </div>
          <div>
            <Label>Tipo de jogo</Label>
            <select data-testid="match-official" className={inputCls} value={form.official ? "1" : "0"} onChange={(e) => setForm((f) => ({ ...f, official: e.target.value === "1" }))}>
              <option value="1">Oficial</option>
              <option value="0">Preparação / Treino</option>
            </select>
          </div>
          {form.official && (
            <>
              <div>
                <Label>Tipo de prova</Label>
                <select data-testid="match-competition-type" className={inputCls} value={form.competition_type} onChange={set("competition_type")}>
                  <option value="Campeonato">Campeonato</option>
                  <option value="Taça">Taça</option>
                </select>
              </div>
              <div className="sm:col-span-2">
                <Label>Prova / Competição</Label>
                <input list="prova-list" data-testid="match-competition" className={inputCls} value={form.competition} onChange={set("competition")} placeholder="Ex: Liga 3 · Taça de Portugal" />
                <datalist id="prova-list">
                  {competitions?.map((c) => (
                    <option key={c.id} value={c.name} />
                  ))}
                </datalist>
              </div>
            </>
          )}
          <div>
            <Label>Data</Label>
            <input data-testid="match-date" type="date" className={inputCls} value={form.match_date} onChange={set("match_date")} />
          </div>
          <div>
            <Label>Hora</Label>
            <input type="time" className={inputCls} value={form.kickoff} onChange={set("kickoff")} />
          </div>
          <div className="sm:col-span-2">
            <Label>Estádio / Recinto</Label>
            <input className={inputCls} value={form.venue} onChange={set("venue")} placeholder="Estádio Silvano Tijerina" />
          </div>
          <div className="sm:col-span-2">
            <Label>Email do adversário</Label>
            <input data-testid="match-opponent-email" type="email" className={inputCls} value={form.opponent_email} onChange={set("opponent_email")} placeholder="user_56539497@example.com" />
          </div>
        </div>
        <button
          type="submit"
          data-testid="save-match-btn"
          disabled={saving}
          className="mt-6 flex w-full items-center justify-center gap-2 rounded-lg bg-[#0F3875] py-3 font-semibold text-white hover:bg-[#15407A] disabled:opacity-60"
        >
          {saving ? <Loader2 className="h-5 w-5 animate-spin" /> : <Plus className="h-4 w-4" />}
          Criar Jogo
        </button>
      </form>
    </div>
  );
}

const Label = ({ children }) => (
  <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-500">{children}</label>
);
