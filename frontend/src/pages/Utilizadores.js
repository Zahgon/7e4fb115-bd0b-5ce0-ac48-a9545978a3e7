import { useEffect, useState } from "react";
import { api, apiError } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { toast } from "sonner";
import { Plus, Loader2, Trash2, UserPlus, ShieldCheck, BookOpen, Share2 } from "lucide-react";
import { FUNCOES, ESCALOES, ALL_ACCESS_FUNCOES } from "@/lib/constants";

const GUIDE_URL = `${window.location.origin}/guia-team-managers.pdf`;

const shareGuide = async () => {
  const text = `Guia do Team Manager · SC Corral Formação: ${GUIDE_URL}`;
  try {
    if (navigator.share) {
      await navigator.share({ title: "Guia do Team Manager", text, url: GUIDE_URL });
      return;
    }
    await navigator.clipboard.writeText(GUIDE_URL);
    toast.success("Link do guia copiado");
  } catch (err) {
    if (err?.name !== "AbortError") toast.error("Não foi possível partilhar");
  }
};

function GuideCard() {
  return (
    <div data-testid="guide-card" className="flex flex-wrap items-center gap-2 rounded-xl border border-[#E5A93C]/40 bg-[#E5A93C]/10 px-3 py-2">
      <BookOpen className="h-4 w-4 text-[#9a6a12]" />
      <span className="text-sm font-semibold text-[#15407A]">Guia do Team Manager</span>
      <a data-testid="guide-open" href="/guia-team-managers.pdf" target="_blank" rel="noreferrer" className="rounded-lg bg-white px-3 py-1.5 text-xs font-semibold text-[#15407A] shadow-sm hover:bg-slate-50">
        Abrir PDF
      </a>
      <button data-testid="guide-share" type="button" onClick={shareGuide} className="flex items-center gap-1 rounded-lg bg-[#E5A93C] px-3 py-1.5 text-xs font-semibold text-[#15407A] hover:bg-[#d97706]">
        <Share2 className="h-3.5 w-3.5" /> Partilhar
      </button>
      <a data-testid="guide-whatsapp" href={`https://wa.me/?text=${encodeURIComponent(`Guia do Team Manager · SC Corral Formação: ${GUIDE_URL}`)}`} target="_blank" rel="noreferrer" className="rounded-lg bg-[#16a34a] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#15803d]">
        WhatsApp
      </a>
    </div>
  );
}

const inputCls =
  "w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-[#E5A93C]";

export default function Utilizadores() {
  const { user } = useAuth();
  const [users, setUsers] = useState(null);
  const empty = { name: "", email: "", password: "", funcao: FUNCOES[0], escalao: ESCALOES[1] };
  const [form, setForm] = useState(empty);
  const [saving, setSaving] = useState(false);

  const load = () =>
    api
      .get("/auth/users")
      .then((r) => setUsers(r.data))
      .catch((e) => {
        toast.error(apiError(e));
        setUsers([]);
      });

  useEffect(() => {
    load();
  }, []);

  const create = async (e) => {
    e.preventDefault();
    if (!form.email || !form.password) return toast.error("Preenche email e password");
    setSaving(true);
    try {
      await api.post("/auth/users", form);
      setForm(empty);
      await load();
      toast.success("Utilizador criado");
    } catch (err) {
      toast.error(apiError(err));
    } finally {
      setSaving(false);
    }
  };

  const remove = async (id) => {
    if (!window.confirm("Eliminar este utilizador?")) return;
    try {
      await api.delete(`/auth/users/${id}`);
      await load();
    } catch (err) {
      toast.error(apiError(err));
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Utilizadores</h1>
          <p className="text-sm text-slate-500">Cria acessos individuais para quem vai usar a aplicação.</p>
        </div>
        <GuideCard />
      </div>

      <form onSubmit={create} className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="mb-4 flex items-center gap-2">
          <UserPlus className="h-5 w-5 text-[#0F3875]" />
          <h3 className="text-lg font-semibold text-slate-900">Novo utilizador</h3>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <input data-testid="user-name" className={inputCls} placeholder="Nome" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          <input data-testid="user-email" type="email" className={inputCls} placeholder="Email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
          <input data-testid="user-password" type="text" className={inputCls} placeholder="Password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
          <select data-testid="user-funcao" className={inputCls} value={form.funcao} onChange={(e) => setForm({ ...form, funcao: e.target.value })}>
            {FUNCOES.map((f) => <option key={f} value={f}>{f}</option>)}
          </select>
          {ALL_ACCESS_FUNCOES.includes(form.funcao) ? (
            <p data-testid="user-diretor-note" className="flex items-center rounded-lg bg-slate-50 px-3 py-2.5 text-xs text-slate-500">{form.funcao}: acesso a todos os escalões</p>
          ) : (
            <select data-testid="user-escalao" className={inputCls} value={form.escalao} onChange={(e) => setForm({ ...form, escalao: e.target.value })}>
              {ESCALOES.map((x) => <option key={x} value={x}>{x}</option>)}
            </select>
          )}
          <button type="submit" disabled={saving} data-testid="create-user-btn" className="flex items-center justify-center gap-2 rounded-lg bg-[#0F3875] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#15407A] disabled:opacity-60">
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />} Criar
          </button>
        </div>
      </form>

      {users === null ? (
        <div className="flex h-32 items-center justify-center">
          <Loader2 className="h-6 w-6 animate-spin text-[#0F3875]" />
        </div>
      ) : (
        <div className="space-y-3">
          {users.map((u) => (
            <div key={u.id} data-testid={`user-${u.id}`} className="flex items-center justify-between rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="flex items-center gap-3">
                <div className="grid h-10 w-10 place-items-center rounded-full bg-[#0F3875] text-sm font-bold text-white">
                  {(u.name || u.email)[0]?.toUpperCase()}
                </div>
                <div>
                  <p className="flex items-center gap-1.5 font-semibold text-slate-900">
                    {u.name || u.email}
                    {u.role === "admin" && <ShieldCheck className="h-4 w-4 text-[#E5A93C]" />}
                  </p>
                  <p className="text-xs text-slate-500">{u.email}</p>
                  {(u.funcao || u.escalao) && (
                    <p className="mt-0.5 text-xs text-[#0F3875]">
                      {[u.funcao, u.escalao].filter(Boolean).join(" · ")}
                    </p>
                  )}
                </div>
              </div>
              {u.id !== user?.id && u.role !== "admin" && (
                <button onClick={() => remove(u.id)} data-testid={`delete-user-${u.id}`} className="grid h-9 w-9 place-items-center rounded-lg text-slate-400 hover:bg-red-50 hover:text-red-600">
                  <Trash2 className="h-4 w-4" />
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
