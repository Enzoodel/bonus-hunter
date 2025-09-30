import React, { useEffect, useMemo, useState } from "react";

function num(n, d = 2) { const x = Number.isFinite(+n) ? +n : 0; return +x.toFixed(d); }
function uid() { return Math.random().toString(36).slice(2, 10); }
const todayStr = () => new Date().toLocaleDateString();

const LS_KEY = "bonus-hunt-app:multi:v1.4.2";

const defaultHunt = (name = `Hunt ${todayStr()}`, currency = "$", casino = "", startBalance = 0, endBalance = 0) => ({
  id: uid(),
  name,
  currency,
  casino,
  startTime: new Date().toISOString(),
  startBalance,
  endBalance,
  bonuses: [], // {id, game, bet, status:'saved'|'opened', payout, note}
  notes: "",
});

const defaultStore = () => ({
  hunts: [ defaultHunt() ],
  selectedId: null,
  dark: true,
  showNewHunt: false,
});

export default function App() {
  const [store, setStore] = useState(defaultStore());

  useEffect(() => {
    const raw = localStorage.getItem(LS_KEY);
    if (raw) {
      try {
        const parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.hunts)) {
          setStore(s => ({ ...s, ...parsed, selectedId: parsed.selectedId ?? parsed.hunts[0]?.id }));
          return;
        }
      } catch {}
    }
    setStore(s => ({ ...s, selectedId: s.hunts[0].id, showNewHunt: true }));
  }, []);

  useEffect(() => {
    localStorage.setItem(LS_KEY, JSON.stringify(store));
    const root = document.documentElement;
    if (store.dark) root.classList.add("dark"); else root.classList.remove("dark");
  }, [store]);

  const selected = store.hunts.find(h => h.id === store.selectedId) ?? store.hunts[0];

  function setSelected(patch) {
    setStore(s => ({ ...s, hunts: s.hunts.map(h => h.id === selected.id ? { ...h, ...patch } : h) }));
  }

  function addHuntWithMeta(meta) {
    const nh = defaultHunt(meta.name || `Hunt ${todayStr()}`, meta.currency || "$", meta.casino || "", num(meta.startBalance), num(meta.endBalance));
    setStore(s => ({ ...s, hunts: [nh, ...s.hunts], selectedId: nh.id, showNewHunt: false }));
  }

  function addHunt() { setStore(s => ({ ...s, showNewHunt: true })); }
  function duplicateHunt(id) {
    const src = store.hunts.find(h => h.id === id);
    if (!src) return;
    const clone = { ...src, id: uid(), name: src.name + " (copia)" };
    setStore(s => ({ ...s, hunts: [clone, ...s.hunts], selectedId: clone.id }));
  }
  function deleteHunt(id) {
    setStore(s => {
      const arr = s.hunts.filter(h => h.id !== id);
      const newSel = arr[0]?.id || null;
      return { ...s, hunts: arr, selectedId: newSel };
    });
  }
  function setBonus(id, patch) { setSelected({ bonuses: selected.bonuses.map(b => (b.id === id ? { ...b, ...patch } : b)) }); }
  function delBonus(id) { setSelected({ bonuses: selected.bonuses.filter(b => b.id !== id) }); }

  // UI state (add bonus)
  const [formGame, setFormGame] = useState("");
  const [formBet, setFormBet] = useState("");
  const [formNote, setFormNote] = useState("");
  const [filter, setFilter] = useState("all");

  const stats = useMemo(() => {
    const opened = selected?.bonuses.filter(b => b.status === "opened") ?? [];
    const totalPayout = opened.reduce((s, b) => s + num(b.payout), 0);
    const openedCount = opened.length;
    const totalCount = selected?.bonuses.length ?? 0;
    const sumBet = (selected?.bonuses ?? []).reduce((s,b)=>s+num(b.bet),0);
    const avgBet = totalCount>0 ? sumBet/totalCount : 0;
    const avgX = openedCount > 0 ? opened.reduce((s, b) => s + (num(b.bet) > 0 ? num(b.payout) / num(b.bet) : 0), 0) / openedCount : 0;
    const openedPct = totalCount > 0 ? (openedCount / totalCount) * 100 : 0;
    const totalCost = Math.max(0, num(selected?.startBalance) - num(selected?.endBalance));
    const avgCost = totalCount>0 ? totalCost/totalCount : 0;
    const reqX = sumBet>0 ? totalCost/sumBet : 0;
    return { totalPayout, openedCount, totalCount, avgX, openedPct, avgBet, totalCost, avgCost, reqX, sumBet };
  }, [selected]);

  const filtered = (selected?.bonuses ?? []).filter(b => filter === "all" ? true : filter === "saved" ? b.status === "saved" : b.status === "opened");

  function addBonus() {
    const game = formGame.trim(); if (!game) return;
    const bet = num(formBet);
    const note = formNote.trim();
    const b = { id: uid(), game, bet, status: "saved", payout: 0, note };
    setSelected({ bonuses: [b, ...selected.bonuses] });
    setFormGame(""); setFormBet(""); setFormNote("");
  }

  // ====== Generador de texto ======
  const [textSep, setTextSep] = useState(" | ");
  const [textFilter, setTextFilter] = useState("all");
  const [textMax, setTextMax] = useState(""); // vacío = sin límite

  function fmtBetPlain(n) {
    const s = Number(n||0).toFixed(2);
    return s.endsWith(".00") ? s.slice(0, -3) : s;
  }

  const textOutput = useMemo(() => {
    const all = (selected?.bonuses ?? [])
      .filter(b => textFilter === "all" ? true : textFilter === "saved" ? b.status === "saved" : b.status === "opened");
    const limit = String(textMax).trim() === "" ? all.length : Math.max(1, Number(textMax)||all.length);
    // numeración **sin límite**: usamos el índice real del array
    const items = all.map((b, i) => {
      const note = b.note && String(b.note).trim() ? ` (${String(b.note).trim()})` : "";
      return `${i+1}. ${b.game}${note} BET $${fmtBetPlain(b.bet)}`;
    });
    return items.slice(0, limit).join(textSep);
  }, [selected, textSep, textFilter, textMax]);

  return (
    <div className="min-h-screen bg-[#0b0e12] text-zinc-100">
      <div className="grid grid-cols-1 md:grid-cols-[300px_1fr]">
        {/* Sidebar */}
        <aside className="border-b md:border-b-0 md:border-r border-zinc-800">
          <div className="p-4 flex items-center justify-between">
            <h2 className="text-lg font-semibold">Hunts</h2>
            <button onClick={()=>setStore(s=>({...s, showNewHunt:true}))} className="rounded-lg bg-indigo-600 px-3 py-1 text-sm text-white">+ Nuevo</button>
          </div>
          <div className="px-2 pb-2 space-y-1 max-h-[50vh] md:max-h-[calc(100vh-360px)] overflow-auto">
            {store.hunts.map(h => (
              <div key={h.id} className={`group flex items-center justify-between rounded-lg px-2 py-2 cursor-pointer ${h.id===store.selectedId? "bg-zinc-800": "hover:bg-zinc-800/70"}`} onClick={() => setStore(s => ({ ...s, selectedId: h.id }))}>
                <div className="truncate">
                  <div className="text-sm font-medium truncate">{h.name}</div>
                  <div className="text-[11px] text-zinc-400 truncate">{h.bonuses.length} bonos</div>
                </div>
                <div className="flex gap-1 opacity-0 group-hover:opacity-100">
                  <button onClick={(e)=>{e.stopPropagation(); const src=h; const clone={...src, id:uid(), name:src.name+" (copia)"}; setStore(s=>({...s, hunts:[clone, ...s.hunts], selectedId: clone.id }))}} className="rounded px-2 py-1 text-xs border border-zinc-700">DUP</button>
                  <button onClick={(e)=>{e.stopPropagation(); setStore(s=>{const arr=s.hunts.filter(x=>x.id!==h.id); return {...s, hunts:arr, selectedId:arr[0]?.id||null}})}} className="rounded px-2 py-1 text-xs border border-rose-400 text-rose-400">DEL</button>
                </div>
              </div>
            ))}
          </div>

          {/* Generador de texto */}
          <div className="p-3 border-t border-zinc-800 space-y-3">
            <div className="text-xs uppercase tracking-wide text-zinc-400">Generar texto para copiar</div>
            <div className="grid grid-cols-2 gap-2 text-sm">
              <label className="col-span-2">Separador</label>
              <input className="col-span-2" value={textSep} onChange={e=>setTextSep(e.target.value)} placeholder=" | "/>
              <label>Filtro</label>
              <select value={textFilter} onChange={e=>setTextFilter(e.target.value)}>
                <option value="all">Todos</option>
                <option value="saved">Guardados</option>
                <option value="opened">Abiertos</option>
              </select>
              <label>Máx. ítems</label>
              <input type="number" value={textMax} onChange={e=>setTextMax(e.target.value)} placeholder="(vacío = todos)"/>
              <span className="col-span-2"><small className="help">Formato: <code>N. Slot (nota) BET $monto</code>. Dejá <b>Máx. ítems</b> vacío para incluir todos.</small></span>
            </div>
            <textarea id="textOutput" className="w-full h-28 resize-none" readOnly value={textOutput} />
            <button onClick={async()=>{
              try { await navigator.clipboard.writeText(textOutput||""); alert("Copiado ✅"); }
              catch { const ta=document.getElementById("textOutput"); ta.select(); document.execCommand("copy"); alert("Copiado ✅"); }
            }} className="w-full rounded-lg bg-emerald-600 px-3 py-2 text-sm font-semibold text-white hover:bg-emerald-500">Copiar</button>
          </div>
        </aside>

        {/* Main */}
        <main className="p-4 space-y-6">
          {/* Info + Stats */}
          <div className="grid lg:grid-cols-2 gap-4">
            <div className="card">
              <h3 className="mb-3 text-lg font-bold">{selected.name}</h3>
              <dl className="grid grid-cols-2 gap-y-2 text-sm">
                <Label>Nombre</Label><Value>{selected.name}</Value>
                <Label>Casino</Label><Value>{selected.casino || "—"}</Value>
                <Label>Inicio</Label><Value>{new Date(selected.startTime).toLocaleString()}</Value>
                <Label>Saldo inicial</Label><Value>{selected.currency} {num(selected.startBalance,2).toLocaleString()}</Value>
                <Label>Saldo final</Label><Value>{selected.currency} {num(selected.endBalance,2).toLocaleString()}</Value>
                <Label>Notas</Label><Value className="col-span-1">{selected.notes || "—"}</Value>
              </dl>
            </div>

            <div className="card">
              <h3 className="mb-3 text-lg font-bold">Estadísticas del Hunt</h3>
              <dl className="grid grid-cols-2 gap-3 text-sm">
                <Stat label="Bonos totales" value={String(stats.totalCount)} />
                <Stat label="Prom. Bet" value={`${selected.currency} ${num(stats.avgBet,2).toLocaleString()}`} />
                <Stat label="Costo total" value={`${selected.currency} ${num(stats.totalCost,2).toLocaleString()}`} />
                <Stat label="Prom. Costo/Bono" value={`${selected.currency} ${num(stats.avgCost,2).toLocaleString()}`} />
                <Stat label="Bet total" value={`${selected.currency} ${num(stats.sumBet,2).toLocaleString()}`} />
                <Stat label="X requerido (breakeven)" value={`${num(stats.reqX,2)}x`} />
                <Stat label="Abiertos" value={`${stats.openedCount}/${stats.totalCount} (${num(stats.openedPct,1)}%)`} />
                <Stat label="Avg. X (abiertos)" value={`${num(stats.avgX,2)}x`} />
                <Stat label="Payout total (abiertos)" value={`${selected.currency} ${num(stats.totalPayout,2).toLocaleString()}`} />
              </dl>
            </div>
          </div>

          {/* Add bonus */}
          <div className="card">
            <h2 className="mb-3 text-lg font-semibold">Agregar bono</h2>
            <div className="grid grid-cols-1 gap-3 md:grid-cols-5">
              <Field label="Nombre del slot">
                <input placeholder="Ej: Gates of Olympus" value={formGame} onChange={e=>setFormGame(e.target.value)} />
              </Field>
              <Field label={`Bet (${selected.currency})`}>
                <input type="number" step="0.01" placeholder="0.20" value={formBet} onChange={e=>setFormBet(e.target.value)} />
              </Field>
              <Field label="Nota">
                <input placeholder="@usuario que sugirió" value={formNote} onChange={e=>setFormNote(e.target.value)} />
              </Field>
              <div className="flex items-end md:col-span-2">
                <button onClick={addBonus} className="w-full rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-500">Añadir</button>
              </div>
            </div>
          </div>

          {/* Filter + List */}
          <div className="card">
            <div className="mb-3 flex items-center justify-between gap-2">
              <h2 className="text-lg font-semibold">Bonos</h2>
              <div className="flex items-center gap-2 text-sm">
                <label>Filtro</label>
                <select value={filter} onChange={e=>setFilter(e.target.value)}>
                  <option value="all">Todos</option>
                  <option value="saved">Guardados</option>
                  <option value="opened">Abiertos</option>
                </select>
              </div>
            </div>
            <div className="overflow-auto">
              <table className="w-full text-left text-sm">
                <thead className="sticky top-0 bg-[#11161c]">
                  <tr>
                    <Th>Nombre del slot</Th>
                    <Th>Bet</Th>
                    <Th>Estado</Th>
                    <Th>Payout</Th>
                    <Th>x</Th>
                    <Th>Nota</Th>
                    <Th className="text-right">Acciones</Th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.length === 0 && (<tr><td colSpan={7} className="px-3 py-6 text-center text-zinc-400">Sin entradas aún.</td></tr>)}
                  {filtered.map(b => (
                    <tr key={b.id} className="border-b last:border-0 border-zinc-800">
                      <Td><input value={b.game} onChange={e=>setBonus(b.id,{game:e.target.value})} /></Td>
                      <Td><input type="number" step="0.01" value={b.bet} onChange={e=>setBonus(b.id,{bet:num(e.target.value)})} /></Td>
                      <Td>
                        <select value={b.status} onChange={e=>setBonus(b.id,{status:e.target.value})}>
                          <option value="saved">Guardado</option>
                          <option value="opened">Abierto</option>
                        </select>
                      </Td>
                      <Td><input type="number" step="0.01" value={b.payout} onChange={e=>setBonus(b.id,{payout:num(e.target.value)})} /></Td>
                      <Td><span className="rounded border px-2 py-1 text-xs border-zinc-700">{b.bet>0?num(num(b.payout)/num(b.bet),2):0}x</span></Td>
                      <Td><input value={b.note || ""} onChange={e=>setBonus(b.id,{note:e.target.value})} /></Td>
                      <Td className="text-right">
                        <div className="flex justify-end gap-2">
                          {b.status === "saved" && (
                            <button onClick={()=>setBonus(b.id,{status:"opened"})} className="rounded-lg bg-emerald-600 px-3 py-1 text-xs font-semibold text-white hover:bg-emerald-500">Marcar abierto</button>
                          )}
                          <button onClick={()=>delBonus(b.id)} className="rounded-lg bg-rose-600 px-3 py-1 text-xs font-semibold text-white hover:bg-rose-500">Eliminar</button>
                        </div>
                      </Td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </main>
      </div>

      {store.showNewHunt && (<NewHuntModal onCancel={()=>setStore(s=>({...s, showNewHunt:false}))} onCreate={addHuntWithMeta} />)}
    </div>
  );
}

function NewHuntModal({ onCancel, onCreate }) {
  const [name, setName] = useState(`Hunt ${new Date().toLocaleDateString()}`);
  const [currency, setCurrency] = useState("ARS");
  const [casino, setCasino] = useState("");
  const [startBalance, setStartBalance] = useState("");
  const [endBalance, setEndBalance] = useState("");

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/60 backdrop-blur-sm p-4">
      <div className="w-full max-w-xl rounded-2xl border border-zinc-800 bg-[#0f1319] p-4 shadow-xl">
        <h3 className="text-lg font-bold mb-2">Crear Bonus Hunt</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-sm">
          <Field label="Nombre del hunt"><input value={name} onChange={e=>setName(e.target.value)} /></Field>
          <Field label="Moneda"><input value={currency} onChange={e=>setCurrency(e.target.value)} /></Field>
          <Field label="Casino"><input value={casino} onChange={e=>setCasino(e.target.value)} /></Field>
          <Field label="Saldo inicial"><input type="number" step="0.01" value={startBalance} onChange={e=>setStartBalance(e.target.value)} /></Field>
          <Field label="Saldo final"><input type="number" step="0.01" value={endBalance} onChange={e=>setEndBalance(e.target.value)} /></Field>
        </div>
        <div className="mt-4 flex justify-end gap-2">
          <button onClick={onCancel} className="rounded-lg border border-zinc-700 px-4 py-2 text-sm">Cancelar</button>
          <button onClick={()=>onCreate({ name, currency, casino, startBalance, endBalance })} className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white">Crear</button>
        </div>
      </div>
    </div>
  );
}

function Label({ children }) { return <dt className="text-zinc-400">{children}</dt>; }
function Value({ children, className="" }) { return <dd className={`font-medium ${className}`}>{children}</dd>; }

function Stat({ label, value, positive }) {
  return (
    <div className="rounded-xl border border-zinc-800 p-3 bg-[#121821]">
      <div className="text-[10px] uppercase tracking-wide text-zinc-400">{label}</div>
      <div className={`mt-1 text-base font-semibold ${positive===true?"text-emerald-400":positive===false?"text-rose-400":"text-zinc-100"}`}>{value}</div>
    </div>
  );
}

function Field({ label, children }) {
  return (
    <label className="flex flex-col gap-1">
      <span className="text-xs uppercase tracking-wide text-zinc-400">{label}</span>
      {children}
    </label>
  );
}

function Th({ children, className = "" }) {
  return <th className={`px-3 py-2 font-semibold ${className}`}>{children}</th>;
}

function Td({ children, className = "" }) {
  return <td className={`px-3 py-2 align-middle ${className}`}>{children}</td>;
}
