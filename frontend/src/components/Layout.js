import { Outlet, NavLink, useNavigate } from "react-router-dom";
import { useAuth } from "@/context/AuthContext";
import { CalendarDays, Users, LogOut, RefreshCw } from "lucide-react";
import { isCoordUser } from "@/lib/constants";

const navItems = [
  { to: "/", label: "Jogos", short: "Jogos", icon: CalendarDays, end: true },
  { to: "/fpf", label: "FPF", short: "FPF", icon: RefreshCw, coordOnly: true },
  { to: "/utilizadores", label: "Utilizadores", short: "Contas", icon: Users, coordOnly: true },
];

export default function Layout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const isCoord = isCoordUser(user);
  const items = navItems.filter((it) => !it.coordOnly || isCoord);

  const doLogout = () => {
    logout();
    navigate("/login");
  };

  return (
    <div className="min-h-screen bg-[var(--page-bg,#f1f5f9)] pb-20 transition-colors duration-300 md:pb-0">
      <header className="sticky top-0 z-50 border-b border-[#E5A93C]/30 bg-[#15407A] text-white shadow-lg">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <NavLink to="/" className="flex items-center gap-3">
            <img
              src="/logo-club.jpg"
              alt="SC Corral Formação"
              className="h-11 w-11 rounded-md object-cover ring-1 ring-[#E5A93C]/40"
            />
            <div className="leading-tight">
              <p className="font-condensed text-lg font-bold uppercase tracking-wide text-white">
                Team Managers
              </p>
              <p className="text-[11px] uppercase tracking-[0.2em] text-[#E5A93C]">
                SC Corral · Formação
              </p>
            </div>
          </NavLink>

          <nav className="hidden items-center gap-1 md:flex">
            {items.map((it) => (
              <div key={it.to} className="flex items-center">
                {it.isolated && <span className="mx-1.5 h-6 w-px bg-white/20" aria-hidden="true" />}
                <NavLink
                  to={it.to}
                  end={it.end}
                  data-testid={`nav-${it.label.toLowerCase()}`}
                  className={({ isActive }) =>
                    `flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                      isActive
                        ? "bg-white/10 text-[#E5A93C]"
                        : it.isolated
                        ? "text-[#E5A93C]/90 ring-1 ring-[#E5A93C]/30 hover:bg-white/5"
                        : "text-slate-200 hover:bg-white/5 hover:text-white"
                    }`
                  }
                >
                  <it.icon className="h-4 w-4" />
                  {it.label}
                </NavLink>
              </div>
            ))}
          </nav>

          <div className="flex items-center gap-3">
            <span className="hidden text-right sm:block">
              <span className="block text-sm text-slate-200">{user?.name || user?.email}</span>
              {user?.escalao && (
                <span className="block text-[11px] text-[#E5A93C]">{user.escalao}</span>
              )}
            </span>
            <button
              onClick={doLogout}
              data-testid="logout-btn"
              className="flex items-center gap-2 rounded-lg border border-white/15 px-3 py-1.5 text-sm text-slate-200 transition-colors hover:bg-white/10"
            >
              <LogOut className="h-4 w-4" />
              <span className="hidden sm:inline">Sair</span>
            </button>
          </div>
        </div>
        <div className="h-1 w-full bg-gradient-to-r from-[#E5A93C] via-[#E5A93C] to-[#0F3875]" />
      </header>

      <main className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6">
        <Outlet />
      </main>

      {/* Mobile bottom dock */}
      <nav
        className="fixed bottom-0 left-0 right-0 z-40 flex border-t border-white/10 bg-[#15407A] px-1 pt-1 md:hidden"
        style={{ paddingBottom: "max(0.4rem, env(safe-area-inset-bottom))" }}
      >
        {items.map((it) => (
          <NavLink
            key={it.to}
            to={it.to}
            end={it.end}
            data-testid={`mobile-nav-${it.label.toLowerCase()}`}
            className={({ isActive }) =>
              `flex min-w-0 flex-1 flex-col items-center justify-start gap-1 rounded-lg px-0.5 py-1.5 transition-colors ${
                isActive ? "text-[#E5A93C]" : "text-slate-300"
              }`
            }
          >
            {({ isActive }) => (
              <>
                <span className={`flex h-8 w-full items-center justify-center rounded-full transition-colors ${isActive ? "bg-[#E5A93C]/15" : ""}`}>
                  <it.icon className="h-[22px] w-[22px]" strokeWidth={isActive ? 2.4 : 2} />
                </span>
                <span className="w-full truncate text-center text-[10px] font-medium leading-none">{it.short || it.label}</span>
              </>
            )}
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
