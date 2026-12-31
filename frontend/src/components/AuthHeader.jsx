function formatRole(role) {
  if (!role) {
    return 'Player';
  }
  return role.charAt(0).toUpperCase() + role.slice(1);
}

export default function AuthHeader({
  user,
  checkingAuth,
  onOpenLogin,
  onOpenRegister,
  onOpenAdmin,
  onLogout,
}) {
  if (checkingAuth && !user) {
    return (
      <span
        className="rounded-full bg-emerald-800/80 px-3 py-1.5 text-xs font-medium text-emerald-100 ring-1 ring-inset ring-emerald-600/50"
        aria-live="polite"
      >
        Checking session...
      </span>
    );
  }

  if (user) {
    return (
      <div className="flex flex-wrap items-center gap-2 sm:gap-2.5">
        <div className="flex items-center gap-2 rounded-full bg-emerald-800/80 py-1 pr-2.5 pl-3 text-sm ring-1 ring-inset ring-emerald-600/50">
          <span className="max-w-[140px] truncate font-medium text-white sm:max-w-[200px]">
            {user.name}
          </span>
          <span className="rounded-full bg-emerald-950/60 px-2 py-0.5 text-xs font-semibold text-emerald-200 ring-1 ring-inset ring-emerald-500/40">
            {formatRole(user.role)}
          </span>
        </div>
        {user.role === 'admin' && (
          <button
            type="button"
            onClick={onOpenAdmin}
            className="cursor-pointer rounded-full bg-amber-400 px-3.5 py-1.5 text-sm font-semibold text-slate-950 shadow-xs transition-colors hover:bg-amber-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
          >
            Admin
          </button>
        )}
        <button
          type="button"
          onClick={onLogout}
          className="cursor-pointer rounded-full border border-emerald-400/50 bg-transparent px-3.5 py-1.5 text-sm font-medium text-white transition-colors hover:bg-emerald-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
        >
          Logout
        </button>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-2">
      <button
        type="button"
        onClick={onOpenLogin}
        className="cursor-pointer rounded-full border border-emerald-400/50 bg-transparent px-3.5 py-1.5 text-sm font-medium text-white transition-colors hover:bg-emerald-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
      >
        Login
      </button>
      <button
        type="button"
        onClick={onOpenRegister}
        className="cursor-pointer rounded-full bg-white px-3.5 py-1.5 text-sm font-semibold text-emerald-900 shadow-xs transition-colors hover:bg-emerald-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
      >
        Register
      </button>
    </div>
  );
}
