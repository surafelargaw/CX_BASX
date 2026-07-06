import { BarChart3, ShieldCheck } from "lucide-react";
import type { ReactNode } from "react";

type AppShellProps = {
  children: ReactNode;
};

export function AppShell({ children }: AppShellProps) {
  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand">
          <div className="brand-mark" aria-hidden="true">
            <BarChart3 size={20} />
          </div>
          <div>
            <h1>Commissioning Analytics</h1>
            <span>CxReporting database analytics</span>
          </div>
        </div>
        <div className="user-strip">
          <ShieldCheck size={16} aria-hidden="true" />
          <span>Application identity</span>
        </div>
      </header>
      {children}
    </div>
  );
}
