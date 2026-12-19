import { useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { useAuth } from "@/context/AuthContext";
import { toast } from "sonner";
import { Loader2, UserPlus } from "lucide-react";
import { FUNCOES, MATCH_ESCALOES as ESCALOES, ALL_ACCESS_FUNCOES } from "@/lib/constants";

const inputCls =
  "w-full rounded-lg border border-white/15 bg-white/10 px-4 py-3 text-white placeholder:text-slate-400 outline-none focus:border-[#E5A93C]";
const labelCls =
  "mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-300";

export default function Register() {
  const { register, apiError } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({
    name: "",
    funcao: FUNCOES[0],
    escalao: ESCALOES[0],
    email: "",
    password: "",
  });
  const [loading, setLoading] = useState(false);

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    if (!form.name.trim()) return toast.error("Indica o teu nome");
    if (!form.email || !form.password) return toast.error("Preenche email e password");
    setLoading(true);
    try {
      await register({ ...form, email: form.email.trim() });
      toast.success(`Bem-vindo, ${form.name}!`);
      navigate("/");
    } catch (err) {
      toast.error(apiError(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-[#15407A] px-4 py-10">
      <div className="pointer-events-none absolute -left-24 -top-24 h-96 w-96 rounded-full bg-[#0F3875] opacity-40 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-24 -right-24 h-96 w-96 rounded-full bg-[#E5A93C] opacity-20 blur-3xl" />

      <div className="relative z-10 w-full max-w-md">
        <div className="mb-6 flex flex-col items-center text-center">
          <img
            src="/logo-club.jpg"
            alt="Sport Clube Corral Formação"
            className="h-20 w-20 rounded-xl object-cover shadow-2xl ring-2 ring-[#E5A93C]/50"
          />
          <h1 className="mt-4 font-condensed text-2xl font-bold uppercase tracking-wide text-white">
            Criar conta
          </h1>
          <p className="text-xs uppercase tracking-[0.25em] text-[#E5A93C]">
            Sport Clube Corral Formação
          </p>
        </div>

        <form onSubmit={submit} className="rounded-2xl border border-white/10 bg-white/5 p-7 backdrop-blur-md">
          <div className="mb-4">
            <label className={labelCls}>Nome</label>
            <input data-testid="reg-name" className={inputCls} value={form.name} onChange={set("name")} placeholder="O teu nome" />
          </div>
          <div className="mb-4 grid grid-cols-2 gap-3">
            <div className={ALL_ACCESS_FUNCOES.includes(form.funcao) ? "col-span-2" : ""}>
              <label className={labelCls}>Função</label>
              <select data-testid="reg-funcao" className={inputCls} value={form.funcao} onChange={set("funcao")}>
                {FUNCOES.map((f) => (
                  <option key={f} value={f} className="text-slate-900">{f}</option>
                ))}
              </select>
            </div>
            {ALL_ACCESS_FUNCOES.includes(form.funcao) ? (
              <p data-testid="reg-diretor-note" className="col-span-2 rounded-lg bg-[#E5A93C]/15 px-3 py-2 text-xs text-[#E5A93C]">
                Como {form.funcao} terás acesso a todos os escalões, tal como o Gestor da App.
              </p>
            ) : (
            <div>
              <label className={labelCls}>Escalão</label>
              <select data-testid="reg-escalao" className={inputCls} value={form.escalao} onChange={set("escalao")}>
                {ESCALOES.map((e) => (
                  <option key={e} value={e} className="text-slate-900">{e}</option>
                ))}
              </select>
            </div>
            )}
          </div>
          <div className="mb-4">
            <label className={labelCls}>Email</label>
            <input data-testid="reg-email" type="email" className={inputCls} value={form.email} onChange={set("email")} placeholder="user_06f5c009@example.com" />
          </div>
          <div className="mb-6">
            <label className={labelCls}>Password</label>
            <input data-testid="reg-password" type="password" className={inputCls} value={form.password} onChange={set("password")} placeholder="••••••••" />
          </div>
          <button
            type="submit"
            data-testid="register-submit"
            disabled={loading}
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#E5A93C] py-3 font-semibold text-[#15407A] transition-colors hover:bg-[#d97706] disabled:opacity-60"
          >
            {loading ? <Loader2 className="h-5 w-5 animate-spin" /> : <UserPlus className="h-4 w-4" />}
            Registar e entrar
          </button>
          <p className="mt-4 text-center text-sm text-slate-300">
            Já tens conta?{" "}
            <Link to="/login" className="font-semibold text-[#E5A93C] hover:underline" data-testid="to-login">
              Entrar
            </Link>
          </p>
        </form>
      </div>
    </div>
  );
}
