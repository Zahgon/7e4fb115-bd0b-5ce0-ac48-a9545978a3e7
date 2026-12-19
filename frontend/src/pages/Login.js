import { useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { useAuth } from "@/context/AuthContext";
import { toast } from "sonner";
import { Loader2, Lock, KeyRound } from "lucide-react";

const labelCls = "mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-300";

export default function Login() {
  const { login, pinLogin, apiError } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [showPin, setShowPin] = useState(false);
  const [pin, setPin] = useState("");
  const [pinLoading, setPinLoading] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      await login(email.trim(), password);
      toast.success("Bem-vindo!");
      navigate("/");
    } catch (err) {
      toast.error(apiError(err));
    } finally {
      setLoading(false);
    }
  };

  const submitPin = async (e) => {
    e.preventDefault();
    setPinLoading(true);
    try {
      await pinLogin(pin.trim());
      toast.success("Acesso Gestor de App");
      navigate("/");
    } catch (err) {
      toast.error(apiError(err));
    } finally {
      setPinLoading(false);
    }
  };

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-[#15407A] px-4">
      <div className="pointer-events-none absolute -left-24 -top-24 h-96 w-96 rounded-full bg-[#0F3875] opacity-40 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-24 -right-24 h-96 w-96 rounded-full bg-[#E5A93C] opacity-20 blur-3xl" />

      <div className="relative z-10 w-full max-w-md">
        <div className="mb-8 flex flex-col items-center text-center">
          <img
            src="/logo-club.jpg"
            alt="Sport Clube Corral Formação"
            className="h-24 w-24 rounded-xl object-cover shadow-2xl ring-2 ring-[#E5A93C]/50"
          />
          <h1 className="mt-5 font-condensed text-3xl font-bold uppercase tracking-wide text-white">
            Team Managers
          </h1>
          <p className="text-sm uppercase tracking-[0.25em] text-[#E5A93C]">
            Sport Clube Corral Formação
          </p>
        </div>

        <form
          onSubmit={submit}
          className="rounded-2xl border border-white/10 bg-white/5 p-7 backdrop-blur-md"
        >
          <div className="mb-4">
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-300">
              Email
            </label>
            <input
              data-testid="login-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              placeholder="user_44d0be7e@example.com"
              className="w-full rounded-lg border border-white/15 bg-white/10 px-4 py-3 text-white placeholder:text-slate-400 outline-none focus:border-[#E5A93C]"
            />
          </div>
          <div className="mb-6">
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-300">
              Password
            </label>
            <input
              data-testid="login-password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              placeholder="••••••••"
              className="w-full rounded-lg border border-white/15 bg-white/10 px-4 py-3 text-white placeholder:text-slate-400 outline-none focus:border-[#E5A93C]"
            />
          </div>
          <button
            type="submit"
            data-testid="login-submit"
            disabled={loading}
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#E5A93C] py-3 font-semibold text-[#15407A] transition-colors hover:bg-[#d97706] disabled:opacity-60"
          >
            {loading ? <Loader2 className="h-5 w-5 animate-spin" /> : <Lock className="h-4 w-4" />}
            Entrar
          </button>
          <p className="mt-4 text-center text-sm text-slate-300">
            Ainda não tens conta?{" "}
            <Link to="/register" className="font-semibold text-[#E5A93C] hover:underline" data-testid="to-register">
              Criar conta
            </Link>
          </p>
        </form>

        <div className="mt-4 rounded-2xl border border-white/10 bg-white/5 p-4 backdrop-blur-md">
          {!showPin ? (
            <button
              type="button"
              data-testid="show-pin-btn"
              onClick={() => setShowPin(true)}
              className="flex w-full items-center justify-center gap-2 text-sm font-semibold text-slate-300 hover:text-[#E5A93C]"
            >
              <KeyRound className="h-4 w-4" /> Acesso Gestor de App
            </button>
          ) : (
            <form onSubmit={submitPin} className="space-y-3">
              <label className={labelCls}>PIN de Gestor</label>
              <div className="flex gap-2">
                <input
                  data-testid="pin-input"
                  type="password"
                  inputMode="numeric"
                  value={pin}
                  onChange={(e) => setPin(e.target.value)}
                  placeholder="••••"
                  className="w-full rounded-lg border border-white/15 bg-white/10 px-4 py-3 text-center tracking-[0.5em] text-white placeholder:text-slate-400 outline-none focus:border-[#E5A93C]"
                  autoFocus
                />
                <button
                  type="submit"
                  data-testid="pin-submit"
                  disabled={pinLoading}
                  className="flex items-center justify-center gap-2 rounded-lg bg-white/10 px-4 py-3 font-semibold text-white hover:bg-white/20 disabled:opacity-60"
                >
                  {pinLoading ? <Loader2 className="h-5 w-5 animate-spin" /> : <KeyRound className="h-4 w-4" />}
                </button>
              </div>
              <p className="text-center text-xs text-slate-400">Visão total de todos os escalões</p>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
