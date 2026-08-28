import React, { useState, useEffect, useMemo } from "react";
import { Plus, ChevronLeft, ChevronRight, X, Trash2, BookMarked } from "lucide-react";

const COLORS = {
  bg: "#12141C",
  surface: "#1A1D29",
  surfaceAlt: "#20232F",
  border: "#2A2E3D",
  text: "#ECE9E2",
  textMuted: "#8A8D9A",
  textFaint: "#565A6B",
  gain: "#5DB88C",
  gainBg: "rgba(93,184,140,0.10)",
  loss: "#D06B6E",
  lossBg: "rgba(208,107,110,0.10)",
  accent: "#D9A857",
  accentDim: "rgba(217,168,87,0.14)",
};

const MONTH_NAMES = [
  "January","February","March","April","May","June",
  "July","August","September","October","November","December",
];
const WEEKDAY_LABELS = ["Mon","Tue","Wed","Thu","Fri","Sat","Sun"];

function pad(n) { return String(n).padStart(2, "0"); }
function toKey(date) { return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`; }
function keyToDate(key) { return new Date(key + "T00:00:00"); }

function fmtMoney(n) {
  const sign = n < 0 ? "-" : "";
  const abs = Math.abs(n);
  if (abs >= 1000) return `${sign}$${(abs / 1000).toFixed(1)}K`;
  return `${sign}$${abs.toFixed(abs % 1 === 0 ? 0 : 2)}`;
}

function buildMonthGrid(year, month) {
  const firstDay = new Date(year, month, 1);
  const lastDay = new Date(year, month + 1, 0);
  const startWeekday = (firstDay.getDay() + 6) % 7; // Monday = 0
  const daysInMonth = lastDay.getDate();
  const cells = [];
  for (let i = 0; i < startWeekday; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(new Date(year, month, d));
  while (cells.length % 7 !== 0) cells.push(null);
  const weeks = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  return weeks;
}

export default function TradingJournal() {
  const [trades, setTrades] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saveError, setSaveError] = useState("");
  const [viewMonth, setViewMonth] = useState(() => {
    const d = new Date();
    return new Date(d.getFullYear(), d.getMonth(), 1);
  });
  const [tab, setTab] = useState("calendar");
  const [selectedDate, setSelectedDate] = useState(null);
  const [addOpen, setAddOpen] = useState(false);
  const [formSymbol, setFormSymbol] = useState("");
  const [formPnl, setFormPnl] = useState("");
  const [formNotes, setFormNotes] = useState("");

  useEffect(() => {
    (async () => {
      try {
        const res = await window.storage.get("trades", false);
        if (res && res.value) setTrades(JSON.parse(res.value));
      } catch (e) {
        // no data saved yet, start empty
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  async function persist(next) {
    setTrades(next);
    try {
      const result = await window.storage.set("trades", JSON.stringify(next), false);
      if (!result) setSaveError("Couldn't save that trade. Try again.");
    } catch (e) {
      setSaveError("Couldn't save that trade. Try again.");
    }
    if (saveError) setTimeout(() => setSaveError(""), 3000);
  }

  function openDay(dateKey) {
    setSelectedDate(dateKey);
    setAddOpen(false);
    setFormSymbol("");
    setFormPnl("");
    setFormNotes("");
  }

  function closeDay() {
    setSelectedDate(null);
    setAddOpen(false);
  }

  function submitTrade(e) {
    e.preventDefault();
    const pnlNum = parseFloat(formPnl);
    if (!selectedDate || isNaN(pnlNum)) return;
    const newTrade = {
      id: Date.now().toString(36) + Math.random().toString(36).slice(2, 7),
      date: selectedDate,
      symbol: formSymbol.trim() || "Trade",
      pnl: pnlNum,
      notes: formNotes.trim(),
    };
    persist([...trades, newTrade]);
    setFormSymbol("");
    setFormPnl("");
    setFormNotes("");
    setAddOpen(false);
  }

  function deleteTrade(id) {
    persist(trades.filter((t) => t.id !== id));
  }

  const tradesByDate = useMemo(() => {
    const map = {};
    trades.forEach((t) => {
      (map[t.date] = map[t.date] || []).push(t);
    });
    return map;
  }, [trades]);

  function dayAgg(dateKey) {
    const list = tradesByDate[dateKey];
    if (!list || list.length === 0) return null;
    return { pnl: list.reduce((s, t) => s + t.pnl, 0), count: list.length };
  }

  const weeks = useMemo(
    () => buildMonthGrid(viewMonth.getFullYear(), viewMonth.getMonth()),
    [viewMonth]
  );

  function weekAgg(week) {
    let pnl = 0, count = 0;
    week.forEach((d) => {
      if (!d) return;
      const agg = dayAgg(toKey(d));
      if (agg) { pnl += agg.pnl; count += agg.count; }
    });
    return { pnl, count };
  }

  const monthTotal = useMemo(() => {
    let pnl = 0, count = 0;
    const y = viewMonth.getFullYear(), m = viewMonth.getMonth();
    trades.forEach((t) => {
      const d = keyToDate(t.date);
      if (d.getFullYear() === y && d.getMonth() === m) { pnl += t.pnl; count++; }
    });
    return { pnl, count };
  }, [trades, viewMonth]);

  const monthlyRollup = useMemo(() => {
    const map = {};
    trades.forEach((t) => {
      const mk = t.date.slice(0, 7);
      if (!map[mk]) map[mk] = { pnl: 0, count: 0 };
      map[mk].pnl += t.pnl;
      map[mk].count += 1;
    });
    return Object.entries(map).sort((a, b) => (a[0] < b[0] ? 1 : -1));
  }, [trades]);

  const dailyList = useMemo(() => {
    return [...trades].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
  }, [trades]);

  function pnlColor(v) { return v > 0 ? COLORS.gain : v < 0 ? COLORS.loss : COLORS.textMuted; }
  function pnlBg(v) { return v > 0 ? COLORS.gainBg : v < 0 ? COLORS.lossBg : "transparent"; }

  const todayKey = toKey(new Date());

  return (
    <div
      style={{
        background: COLORS.bg,
        color: COLORS.text,
        minHeight: "100%",
        fontFamily: "'Space Grotesk', sans-serif",
        padding: "20px 14px 90px",
      }}
    >
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@400;500;600;700&family=IBM+Plex+Mono:wght@400;500;600&display=swap');
        .num { font-family: 'IBM Plex Mono', monospace; }
        .stub {
          border-top: 1px dashed ${COLORS.border};
        }
        .cell-btn { transition: transform 0.12s ease, border-color 0.12s ease; }
        .cell-btn:active { transform: scale(0.97); }
        .tab-btn { transition: background 0.15s ease, color 0.15s ease; }
        input::placeholder, textarea::placeholder { color: ${COLORS.textFaint}; }
        input, textarea { outline: none; }
        input:focus, textarea:focus { border-color: ${COLORS.accent} !important; }
        ::-webkit-scrollbar { width: 6px; height: 6px; }
        ::-webkit-scrollbar-thumb { background: ${COLORS.border}; border-radius: 4px; }
      `}</style>

      {/* Header */}
      <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", marginBottom: 18 }}>
        <div>
          <div style={{ display: "flex", alignItems: "center", gap: 8, color: COLORS.accent, marginBottom: 4 }}>
            <BookMarked size={16} />
            <span className="num" style={{ fontSize: 11, letterSpacing: 2, textTransform: "uppercase" }}>Ledger</span>
          </div>
          <h1 style={{ fontSize: 30, fontWeight: 700, margin: 0, letterSpacing: -0.5 }}>My Journal</h1>
        </div>
        <button
          onClick={() => openDay(todayKey)}
          aria-label="Add trade"
          style={{
            width: 44, height: 44, borderRadius: 12,
            background: COLORS.surface, border: `1px solid ${COLORS.border}`,
            color: COLORS.accent, display: "flex", alignItems: "center", justifyContent: "center",
            cursor: "pointer",
          }}
        >
          <Plus size={20} />
        </button>
      </div>

      {/* Tabs */}
      <div style={{ display: "flex", gap: 8, marginBottom: 18 }}>
        {[["daily", "Daily"], ["monthly", "Monthly"], ["calendar", "Calendar"]].map(([key, label]) => (
          <button
            key={key}
            className="tab-btn"
            onClick={() => setTab(key)}
            style={{
              padding: "8px 16px",
              borderRadius: 20,
              border: `1px solid ${tab === key ? COLORS.accent : COLORS.border}`,
              background: tab === key ? COLORS.accentDim : "transparent",
              color: tab === key ? COLORS.accent : COLORS.textMuted,
              fontSize: 14, fontWeight: 600, cursor: "pointer",
            }}
          >
            {label}
          </button>
        ))}
      </div>

      {loading && (
        <div style={{ color: COLORS.textMuted, fontSize: 14, padding: "40px 0", textAlign: "center" }}>
          Loading journal…
        </div>
      )}

      {!loading && saveError && (
        <div style={{ background: COLORS.lossBg, color: COLORS.loss, padding: "8px 12px", borderRadius: 8, fontSize: 13, marginBottom: 12 }}>
          {saveError}
        </div>
      )}

      {!loading && trades.length === 0 && (
        <div style={{
          border: `1px dashed ${COLORS.border}`, borderRadius: 14, padding: "28px 16px",
          textAlign: "center", color: COLORS.textMuted, fontSize: 14, marginBottom: 18,
        }}>
          No trades logged yet. Tap a day below — or the + button — to add your first entry.
        </div>
      )}

      {/* CALENDAR TAB */}
      {!loading && tab === "calendar" && (
        <div>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 10 }}>
            <button
              onClick={() => setViewMonth(new Date(viewMonth.getFullYear(), viewMonth.getMonth() - 1, 1))}
              style={{ background: "none", border: "none", color: COLORS.textMuted, cursor: "pointer", padding: 6 }}
            >
              <ChevronLeft size={20} />
            </button>
            <div style={{ textAlign: "center" }}>
              <div style={{ fontSize: 18, fontWeight: 700 }}>
                {MONTH_NAMES[viewMonth.getMonth()]}, {viewMonth.getFullYear()}
              </div>
              <div className="num" style={{ fontSize: 12, color: pnlColor(monthTotal.pnl) }}>
                {monthTotal.count > 0 ? `${fmtMoney(monthTotal.pnl)} · ${monthTotal.count} trades` : "No trades this month"}
              </div>
            </div>
            <button
              onClick={() => setViewMonth(new Date(viewMonth.getFullYear(), viewMonth.getMonth() + 1, 1))}
              style={{ background: "none", border: "none", color: COLORS.textMuted, cursor: "pointer", padding: 6 }}
            >
              <ChevronRight size={20} />
            </button>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(7, 1fr) 0.9fr", gap: 4, marginBottom: 4 }}>
            {WEEKDAY_LABELS.map((w) => (
              <div key={w} className="num" style={{ fontSize: 10, color: COLORS.textFaint, textAlign: "center", padding: "2px 0" }}>{w}</div>
            ))}
            <div className="num" style={{ fontSize: 10, color: COLORS.accent, textAlign: "center", padding: "2px 0" }}>WK</div>
          </div>

          {weeks.map((week, wi) => {
            const wAgg = weekAgg(week);
            return (
              <div key={wi} style={{ display: "grid", gridTemplateColumns: "repeat(7, 1fr) 0.9fr", gap: 4, marginBottom: 4 }}>
                {week.map((d, di) => {
                  if (!d) return <div key={di} style={{ background: COLORS.surface, borderRadius: 8, minHeight: 58, opacity: 0.35 }} />;
                  const key = toKey(d);
                  const agg = dayAgg(key);
                  const isToday = key === todayKey;
                  return (
                    <button
                      key={di}
                      className="cell-btn stub"
                      onClick={() => openDay(key)}
                      style={{
                        background: agg ? pnlBg(agg.pnl) : COLORS.surface,
                        border: `1px solid ${isToday ? COLORS.accent : agg ? pnlColor(agg.pnl) + "33" : COLORS.border}`,
                        borderRadius: 8, minHeight: 58, padding: "6px 4px",
                        display: "flex", flexDirection: "column", alignItems: "flex-start",
                        cursor: "pointer", textAlign: "left",
                      }}
                    >
                      <span className="num" style={{ fontSize: 11, color: isToday ? COLORS.accent : COLORS.textMuted }}>{d.getDate()}</span>
                      {agg && (
                        <>
                          <span className="num" style={{ fontSize: 11, fontWeight: 600, color: pnlColor(agg.pnl), marginTop: "auto" }}>
                            {fmtMoney(agg.pnl)}
                          </span>
                          <span style={{ fontSize: 9, color: COLORS.textFaint }}>{agg.count} trade{agg.count > 1 ? "s" : ""}</span>
                        </>
                      )}
                    </button>
                  );
                })}
                <div style={{
                  background: wAgg.count ? COLORS.accentDim : COLORS.surface,
                  border: `1px solid ${wAgg.count ? COLORS.accent + "55" : COLORS.border}`,
                  borderRadius: 8, minHeight: 58, padding: "6px 5px",
                  display: "flex", flexDirection: "column", justifyContent: "center", alignItems: "flex-start",
                }}>
                  {wAgg.count > 0 ? (
                    <>
                      <span className="num" style={{ fontSize: 11, fontWeight: 700, color: pnlColor(wAgg.pnl) }}>{fmtMoney(wAgg.pnl)}</span>
                      <span style={{ fontSize: 9, color: COLORS.textFaint }}>{wAgg.count} trades</span>
                    </>
                  ) : (
                    <span style={{ fontSize: 9, color: COLORS.textFaint }}>—</span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* MONTHLY TAB */}
      {!loading && tab === "monthly" && (
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          {monthlyRollup.length === 0 && (
            <div style={{ color: COLORS.textFaint, fontSize: 13 }}>Nothing to roll up yet.</div>
          )}
          {monthlyRollup.map(([mk, agg]) => {
            const [y, m] = mk.split("-").map(Number);
            return (
              <button
                key={mk}
                onClick={() => { setViewMonth(new Date(y, m - 1, 1)); setTab("calendar"); }}
                style={{
                  display: "flex", justifyContent: "space-between", alignItems: "center",
                  background: COLORS.surface, border: `1px solid ${COLORS.border}`, borderRadius: 10,
                  padding: "12px 14px", cursor: "pointer", textAlign: "left",
                }}
              >
                <span style={{ fontSize: 14, fontWeight: 600 }}>{MONTH_NAMES[m - 1]} {y}</span>
                <span style={{ display: "flex", alignItems: "center", gap: 10 }}>
                  <span style={{ fontSize: 11, color: COLORS.textFaint }}>{agg.count} trades</span>
                  <span className="num" style={{ fontSize: 14, fontWeight: 700, color: pnlColor(agg.pnl) }}>{fmtMoney(agg.pnl)}</span>
                </span>
              </button>
            );
          })}
        </div>
      )}

      {/* DAILY TAB */}
      {!loading && tab === "daily" && (
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          {dailyList.length === 0 && (
            <div style={{ color: COLORS.textFaint, fontSize: 13 }}>No trades logged yet.</div>
          )}
          {dailyList.map((t) => (
            <div key={t.id} style={{
              background: COLORS.surface, border: `1px solid ${COLORS.border}`, borderRadius: 10,
              padding: "10px 14px", display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10,
            }}>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: 13, fontWeight: 600 }}>{t.symbol}</div>
                <div className="num" style={{ fontSize: 11, color: COLORS.textFaint }}>{t.date}</div>
                {t.notes && <div style={{ fontSize: 11, color: COLORS.textMuted, marginTop: 2 }}>{t.notes}</div>}
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: 10, flexShrink: 0 }}>
                <span className="num" style={{ fontSize: 14, fontWeight: 700, color: pnlColor(t.pnl) }}>{fmtMoney(t.pnl)}</span>
                <button onClick={() => deleteTrade(t.id)} style={{ background: "none", border: "none", color: COLORS.textFaint, cursor: "pointer", padding: 4 }} aria-label="Delete trade">
                  <Trash2 size={15} />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* DAY PANEL MODAL */}
      {selectedDate && (
        <div
          onClick={closeDay}
          style={{
            position: "fixed", inset: 0, background: "rgba(0,0,0,0.6)",
            display: "flex", alignItems: "flex-end", justifyContent: "center", zIndex: 50,
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              background: COLORS.surface, borderTop: `1px solid ${COLORS.border}`,
              borderLeft: `1px solid ${COLORS.border}`, borderRight: `1px solid ${COLORS.border}`,
              borderRadius: "18px 18px 0 0", width: "100%", maxWidth: 480,
              maxHeight: "82vh", overflowY: "auto", padding: 18,
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
              <div>
                <div className="num" style={{ fontSize: 11, color: COLORS.textFaint, letterSpacing: 1 }}>ENTRY</div>
                <div style={{ fontSize: 17, fontWeight: 700 }}>
                  {keyToDate(selectedDate).toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric", year: "numeric" })}
                </div>
              </div>
              <button onClick={closeDay} style={{ background: "none", border: "none", color: COLORS.textMuted, cursor: "pointer" }}>
                <X size={20} />
              </button>
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: 8, marginBottom: 14 }}>
              {(tradesByDate[selectedDate] || []).length === 0 && !addOpen && (
                <div style={{ fontSize: 13, color: COLORS.textFaint }}>No trades logged for this day.</div>
              )}
              {(tradesByDate[selectedDate] || []).map((t) => (
                <div key={t.id} style={{
                  display: "flex", justifyContent: "space-between", alignItems: "center",
                  background: COLORS.surfaceAlt, border: `1px solid ${COLORS.border}`, borderRadius: 8, padding: "9px 12px",
                }}>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: 13, fontWeight: 600 }}>{t.symbol}</div>
                    {t.notes && <div style={{ fontSize: 11, color: COLORS.textMuted, marginTop: 2 }}>{t.notes}</div>}
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: 8, flexShrink: 0 }}>
                    <span className="num" style={{ fontSize: 13, fontWeight: 700, color: pnlColor(t.pnl) }}>{fmtMoney(t.pnl)}</span>
                    <button onClick={() => deleteTrade(t.id)} style={{ background: "none", border: "none", color: COLORS.textFaint, cursor: "pointer", padding: 3 }} aria-label="Delete trade">
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            {!addOpen ? (
              <button
                onClick={() => setAddOpen(true)}
                style={{
                  width: "100%", padding: "11px 0", borderRadius: 10,
                  background: COLORS.accentDim, border: `1px solid ${COLORS.accent}55`,
                  color: COLORS.accent, fontWeight: 600, fontSize: 14, cursor: "pointer",
                  display: "flex", alignItems: "center", justifyContent: "center", gap: 6,
                }}
              >
                <Plus size={16} /> Add trade
              </button>
            ) : (
              <form onSubmit={submitTrade} style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                <div>
                  <label style={{ fontSize: 11, color: COLORS.textFaint, display: "block", marginBottom: 4 }}>Symbol / instrument</label>
                  <input
                    value={formSymbol}
                    onChange={(e) => setFormSymbol(e.target.value)}
                    placeholder="e.g. EURUSD"
                    style={{ width: "100%", boxSizing: "border-box", background: COLORS.bg, border: `1px solid ${COLORS.border}`, borderRadius: 8, padding: "9px 11px", color: COLORS.text, fontSize: 14 }}
                  />
                </div>
                <div>
                  <label style={{ fontSize: 11, color: COLORS.textFaint, display: "block", marginBottom: 4 }}>P&L ($, use − for a loss)</label>
                  <input
                    value={formPnl}
                    onChange={(e) => setFormPnl(e.target.value)}
                    placeholder="e.g. -125.50"
                    inputMode="decimal"
                    required
                    className="num"
                    style={{ width: "100%", boxSizing: "border-box", background: COLORS.bg, border: `1px solid ${COLORS.border}`, borderRadius: 8, padding: "9px 11px", color: COLORS.text, fontSize: 14 }}
                  />
                </div>
                <div>
                  <label style={{ fontSize: 11, color: COLORS.textFaint, display: "block", marginBottom: 4 }}>Notes (optional)</label>
                  <textarea
                    value={formNotes}
                    onChange={(e) => setFormNotes(e.target.value)}
                    placeholder="Setup, reasoning, lessons…"
                    rows={2}
                    style={{ width: "100%", boxSizing: "border-box", background: COLORS.bg, border: `1px solid ${COLORS.border}`, borderRadius: 8, padding: "9px 11px", color: COLORS.text, fontSize: 14, resize: "vertical", fontFamily: "inherit" }}
                  />
                </div>
                <div style={{ display: "flex", gap: 8 }}>
                  <button type="button" onClick={() => setAddOpen(false)} style={{ flex: 1, padding: "10px 0", borderRadius: 8, background: "none", border: `1px solid ${COLORS.border}`, color: COLORS.textMuted, cursor: "pointer", fontSize: 14 }}>
                    Cancel
                  </button>
                  <button type="submit" style={{ flex: 2, padding: "10px 0", borderRadius: 8, background: COLORS.accent, border: "none", color: COLORS.bg, fontWeight: 700, cursor: "pointer", fontSize: 14 }}>
                    Save trade
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
