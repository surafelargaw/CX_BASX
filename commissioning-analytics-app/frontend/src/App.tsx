import { AppShell } from "./components/AppShell";
import { SqlDatabasePanel } from "./components/SqlDatabasePanel";

export default function App() {
  return (
    <AppShell>
      <main className="workspace">
        <div className="main-grid">
          <SqlDatabasePanel />
        </div>
      </main>
    </AppShell>
  );
}
