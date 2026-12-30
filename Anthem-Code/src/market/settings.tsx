import type { ReactNode } from "react";
import { Empty, Icon, useApp } from "./ui";

/** One row of a settings page. `to` = it is on another page. `side` = settled on the row itself, a switch. */
export type Setting = { key: string; icon: string; label: string; say?: string; to?: string; side?: ReactNode; body?: ReactNode };

/** Behind the gear, the same for buyers and artists: rows, and one thing open at a time. Computers show both side by side. */
export function SettingsPage({ base = "settings", rows }: { base?: string; rows: Setting[] }) {
  const { path, go } = useApp();
  const open = rows.find((r) => r.key === path[1] && r.body);
  return (
    <div className={open ? "set open" : "set"}>
      <nav className="card set-list" aria-label="Settings">
        <h2>Settings</h2>
        {rows.map((r) => r.side
          ? <div className="set-row" key={r.key}><Icon name={r.icon} /><span><b>{r.label}</b>{r.say && <small>{r.say}</small>}</span>{r.side}</div>
          : <button type="button" className="set-row" key={r.key} aria-current={open === r ? "page" : undefined} onClick={() => go(r.to ?? `${base}/${r.key}`)}><Icon name={r.icon} /><span><b>{r.label}</b>{r.say && <small>{r.say}</small>}</span><Icon name="right" /></button>)}
      </nav>
      {open ? <div className="set-body"><button type="button" className="back" onClick={() => go(base)}><Icon name="back" />Settings</button>{open.body}</div>
        : <div className="set-body set-none"><Empty text="" /></div>}
    </div>
  );
}
