/* eslint-disable no-unused-vars */
import { useState, useCallback } from "react";

// ─── INITIAL DATA ────────────────────────────────────────────────────────────
const INITIAL_COACHES = [
  { id: 1, name: "Coach Carlos", email: "carlos@ltc.mx", password: "ltc2025", role: "admin" },
  { id: 2, name: "Coach Ana",    email: "ana@ltc.mx",    password: "ltc2025", role: "coach" },
  { id: 3, name: "Coach Pedro",  email: "pedro@ltc.mx",  password: "ltc2025", role: "coach" },
];

const INITIAL_TEAMS = [
  { id: 1, name: "Águilas",   color: "#E63946", emoji: "🦅", teamPoints: 0 },
  { id: 2, name: "Lobos",     color: "#2A9D8F", emoji: "🐺", teamPoints: 0 },
  { id: 3, name: "Toros",     color: "#E9C46A", emoji: "🐂", teamPoints: 0 },
  { id: 4, name: "Tigres",    color: "#F4A261", emoji: "🐯", teamPoints: 0 },
  { id: 5, name: "Leones",    color: "#6A4C93", emoji: "🦁", teamPoints: 0 },
  { id: 6, name: "Cóndores",  color: "#1982C4", emoji: "🦅", teamPoints: 0 },
];

const INITIAL_PARTICIPANTS = [
  { id: 1,  name: "Alejandro M.", teamId: 1, personalPoints: 0, bankBalance: 0 },
  { id: 2,  name: "Beatriz G.",   teamId: 1, personalPoints: 0, bankBalance: 0 },
  { id: 3,  name: "Carlos R.",    teamId: 1, personalPoints: 0, bankBalance: 0 },
  { id: 4,  name: "Diana P.",     teamId: 2, personalPoints: 0, bankBalance: 0 },
  { id: 5,  name: "Eduardo L.",   teamId: 2, personalPoints: 0, bankBalance: 0 },
  { id: 6,  name: "Fernanda H.",  teamId: 2, personalPoints: 0, bankBalance: 0 },
  { id: 7,  name: "Gustavo S.",   teamId: 3, personalPoints: 0, bankBalance: 0 },
  { id: 8,  name: "Helena C.",    teamId: 3, personalPoints: 0, bankBalance: 0 },
  { id: 9,  name: "Iván T.",      teamId: 4, personalPoints: 0, bankBalance: 0 },
  { id: 10, name: "Julia B.",     teamId: 4, personalPoints: 0, bankBalance: 0 },
];

const INITIAL_CATEGORIES = [
  { id: 1, name: "Puntualidad",         type: "personal", defaultPts: 5,  active: true, emoji: "⏰" },
  { id: 2, name: "Orden",               type: "personal", defaultPts: 3,  active: true, emoji: "📐" },
  { id: 3, name: "Apuntes del curso",   type: "personal", defaultPts: 5,  active: true, emoji: "📓" },
  { id: 4, name: "Dinámica en equipo",  type: "team",     defaultPts: 10, active: true, emoji: "🤝" },
  { id: 5, name: "Deporte en equipo",   type: "team",     defaultPts: 10, active: true, emoji: "⚽" },
  { id: 6, name: "Limpieza comedor",    type: "team",     defaultPts: 8,  active: true, emoji: "🧹" },
  { id: 7, name: "Servicio acólitos",   type: "team",     defaultPts: 8,  active: true, emoji: "✝️" },
  { id: 8, name: "Actitud positiva",    type: "personal", defaultPts: 5,  active: true, emoji: "⭐" },
];

// ─── STORAGE ─────────────────────────────────────────────────────────────────
const useStore = () => {
  const [coaches,      setCoaches]      = useState(INITIAL_COACHES);
  const [teams,        setTeams]        = useState(INITIAL_TEAMS);
  const [participants, setParticipants] = useState(INITIAL_PARTICIPANTS);
  const [categories,   setCategories]   = useState(INITIAL_CATEGORIES);
  const [transactions, setTransactions] = useState([]);

  const addTransaction = useCallback((tx) => {
    setTransactions(prev => [{ ...tx, id: Date.now(), createdAt: new Date() }, ...prev]);
  }, []);

  const givePersonalPoints = useCallback((participantId, categoryId, amount, coachId, note = "") => {
    setParticipants(prev => prev.map(p =>
      p.id === participantId ? { ...p, personalPoints: p.personalPoints + amount } : p
    ));
    addTransaction({ type: "personal_points", participantId, categoryId, teamId: null, amount, coachId, note });
  }, [addTransaction]);

  const giveTeamPoints = useCallback((teamId, categoryId, amount, coachId, note = "") => {
    setTeams(prev => prev.map(t =>
      t.id === teamId ? { ...t, teamPoints: t.teamPoints + amount } : t
    ));
    addTransaction({ type: "team_points", participantId: null, categoryId, teamId, amount, coachId, note });
  }, [addTransaction]);

  const depositBank = useCallback((participantId, amount, coachId) => {
    setParticipants(prev => prev.map(p =>
      p.id === participantId ? { ...p, bankBalance: p.bankBalance + amount } : p
    ));
    addTransaction({ type: "bank_deposit", participantId, categoryId: null, teamId: null, amount, coachId, note: "Depósito de billetes" });
  }, [addTransaction]);

  const correctTransaction = useCallback((txId, newAmount, coachId, reason) => {
    setTransactions(prev => prev.map(tx => {
      if (tx.id !== txId) return tx;
      const diff = newAmount - tx.amount;
      if (tx.type === "personal_points") {
        setParticipants(ps => ps.map(p =>
          p.id === tx.participantId ? { ...p, personalPoints: p.personalPoints + diff } : p
        ));
      } else if (tx.type === "team_points") {
        setTeams(ts => ts.map(t =>
          t.id === tx.teamId ? { ...t, teamPoints: t.teamPoints + diff } : t
        ));
      }
      return { ...tx, amount: newAmount, corrected: true, correctionNote: reason, correctedBy: coachId };
    }));
  }, []);

  const addParticipant = useCallback((name, teamId) => {
    setParticipants(prev => [...prev, {
      id: Date.now(), name, teamId: parseInt(teamId), personalPoints: 0, bankBalance: 0
    }]);
  }, []);

  const addTeam = useCallback((name, color, emoji) => {
    setTeams(prev => [...prev, { id: Date.now(), name, color, emoji, teamPoints: 0 }]);
  }, []);

  const addCategory = useCallback((name, type, defaultPts, emoji) => {
    setCategories(prev => [...prev, { id: Date.now(), name, type, defaultPts: parseInt(defaultPts), active: true, emoji }]);
  }, []);

  const toggleCategory = useCallback((id) => {
    setCategories(prev => prev.map(c => c.id === id ? { ...c, active: !c.active } : c));
  }, []);

  return {
    coaches, teams, participants, categories, transactions,
    givePersonalPoints, giveTeamPoints, depositBank,
    correctTransaction, addParticipant, addTeam, addCategory, toggleCategory
  };
};

// ─── STYLES ──────────────────────────────────────────────────────────────────
const css = `
  @import url('https://fonts.googleapis.com/css2?family=Syne:wght@400;600;700;800&family=DM+Sans:wght@300;400;500;600&display=swap');

  * { box-sizing: border-box; margin: 0; padding: 0; -webkit-tap-highlight-color: transparent; }

  :root {
    --bg:        #0D0F14;
    --bg2:       #13161E;
    --bg3:       #1A1E29;
    --border:    #252A38;
    --accent:    #F5C842;
    --accent2:   #FF6B35;
    --text:      #F0F2F8;
    --muted:     #6B7394;
    --success:   #2ECC71;
    --danger:    #E63946;
    --radius:    14px;
    --font-head: 'Syne', sans-serif;
    --font-body: 'DM Sans', sans-serif;
  }

  body { background: var(--bg); color: var(--text); font-family: var(--font-body); }

  .app { min-height: 100vh; max-width: 480px; margin: 0 auto; display: flex; flex-direction: column; }

  /* LOGIN */
  .login-wrap { min-height: 100vh; display: flex; flex-direction: column; align-items: center; justify-content: center; padding: 24px; background: var(--bg); position: relative; overflow: hidden; }
  .login-bg { position: absolute; inset: 0; background: radial-gradient(ellipse at 20% 20%, #F5C84220 0%, transparent 60%), radial-gradient(ellipse at 80% 80%, #FF6B3515 0%, transparent 60%); pointer-events: none; }
  .login-logo { font-family: var(--font-head); font-size: 64px; font-weight: 800; letter-spacing: -2px; color: var(--accent); margin-bottom: 4px; }
  .login-sub { color: var(--muted); font-size: 14px; letter-spacing: 3px; text-transform: uppercase; margin-bottom: 48px; }
  .login-card { background: var(--bg2); border: 1px solid var(--border); border-radius: 20px; padding: 32px; width: 100%; max-width: 360px; }
  .field-label { font-size: 11px; font-weight: 600; letter-spacing: 2px; text-transform: uppercase; color: var(--muted); margin-bottom: 8px; }
  .field-input { width: 100%; background: var(--bg3); border: 1px solid var(--border); border-radius: 10px; padding: 14px 16px; color: var(--text); font-family: var(--font-body); font-size: 15px; outline: none; transition: border-color 0.2s; margin-bottom: 16px; }
  .field-input:focus { border-color: var(--accent); }
  .btn-primary { width: 100%; background: var(--accent); color: #0D0F14; border: none; border-radius: 12px; padding: 16px; font-family: var(--font-head); font-size: 16px; font-weight: 700; cursor: pointer; letter-spacing: 1px; transition: opacity 0.15s, transform 0.1s; }
  .btn-primary:active { transform: scale(0.98); opacity: 0.9; }
  .login-error { background: #E6394620; border: 1px solid var(--danger); border-radius: 10px; padding: 12px; color: var(--danger); font-size: 13px; margin-bottom: 16px; text-align: center; }

  /* HEADER */
  .header { background: var(--bg2); border-bottom: 1px solid var(--border); padding: 16px 20px; display: flex; align-items: center; justify-content: space-between; position: sticky; top: 0; z-index: 100; }
  .header-logo { font-family: var(--font-head); font-size: 22px; font-weight: 800; color: var(--accent); }
  .header-coach { font-size: 12px; color: var(--muted); text-align: right; }
  .header-coach strong { display: block; font-size: 14px; color: var(--text); font-weight: 600; }
  .btn-logout { background: var(--bg3); border: 1px solid var(--border); border-radius: 8px; padding: 6px 12px; color: var(--muted); font-size: 12px; cursor: pointer; font-family: var(--font-body); }

  /* NAV */
  .nav { background: var(--bg2); border-top: 1px solid var(--border); display: flex; position: sticky; bottom: 0; z-index: 100; }
  .nav-btn { flex: 1; display: flex; flex-direction: column; align-items: center; gap: 3px; padding: 12px 4px; border: none; background: none; color: var(--muted); font-family: var(--font-body); font-size: 10px; font-weight: 600; letter-spacing: 0.5px; cursor: pointer; transition: color 0.15s; border-top: 2px solid transparent; }
  .nav-btn.active { color: var(--accent); border-top-color: var(--accent); }
  .nav-btn .icon { font-size: 20px; }

  /* CONTENT */
  .content { flex: 1; padding: 20px; overflow-y: auto; }

  /* CARDS */
  .card { background: var(--bg2); border: 1px solid var(--border); border-radius: var(--radius); padding: 18px; margin-bottom: 12px; }
  .card-sm { background: var(--bg3); border: 1px solid var(--border); border-radius: 10px; padding: 14px; margin-bottom: 8px; }

  /* SECTION TITLE */
  .section-title { font-family: var(--font-head); font-size: 22px; font-weight: 800; color: var(--text); margin-bottom: 4px; }
  .section-sub { font-size: 13px; color: var(--muted); margin-bottom: 20px; }

  /* DASHBOARD */
  .dash-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; margin-bottom: 20px; }
  .dash-tile { background: var(--bg2); border: 1px solid var(--border); border-radius: var(--radius); padding: 18px; }
  .dash-tile-val { font-family: var(--font-head); font-size: 32px; font-weight: 800; color: var(--accent); }
  .dash-tile-label { font-size: 11px; color: var(--muted); text-transform: uppercase; letter-spacing: 1.5px; margin-top: 2px; }
  .quick-btn { display: flex; align-items: center; gap: 14px; background: var(--bg2); border: 1px solid var(--border); border-radius: var(--radius); padding: 18px; margin-bottom: 10px; cursor: pointer; transition: border-color 0.15s, background 0.15s; text-align: left; width: 100%; }
  .quick-btn:active { background: var(--bg3); }
  .quick-btn .qb-icon { font-size: 28px; }
  .quick-btn .qb-title { font-family: var(--font-head); font-size: 16px; font-weight: 700; }
  .quick-btn .qb-sub { font-size: 12px; color: var(--muted); margin-top: 1px; }
  .quick-btn.accent-border { border-color: var(--accent); }
  .quick-btn.accent2-border { border-color: var(--accent2); }

  /* MODALS / SHEETS */
  .overlay { position: fixed; inset: 0; background: rgba(0,0,0,0.7); z-index: 200; display: flex; align-items: flex-end; justify-content: center; animation: fadeIn 0.15s; }
  @keyframes fadeIn { from { opacity: 0 } to { opacity: 1 } }
  .sheet { background: var(--bg2); border-radius: 24px 24px 0 0; border: 1px solid var(--border); border-bottom: none; padding: 24px; width: 100%; max-width: 480px; max-height: 92vh; overflow-y: auto; animation: slideUp 0.25s cubic-bezier(.17,.67,.35,1); }
  @keyframes slideUp { from { transform: translateY(60px); opacity: 0 } to { transform: translateY(0); opacity: 1 } }
  .sheet-handle { width: 40px; height: 4px; background: var(--border); border-radius: 2px; margin: 0 auto 20px; }
  .sheet-title { font-family: var(--font-head); font-size: 20px; font-weight: 800; margin-bottom: 4px; }
  .sheet-sub { font-size: 13px; color: var(--muted); margin-bottom: 20px; }

  /* SELECTORS */
  .selector-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-bottom: 16px; }
  .sel-btn { background: var(--bg3); border: 2px solid var(--border); border-radius: 12px; padding: 14px 10px; text-align: center; cursor: pointer; transition: border-color 0.15s, background 0.15s; font-family: var(--font-body); color: var(--text); }
  .sel-btn.selected { border-color: var(--accent); background: #F5C84215; }
  .sel-btn .sb-emoji { font-size: 22px; display: block; margin-bottom: 4px; }
  .sel-btn .sb-name { font-size: 13px; font-weight: 600; }
  .sel-btn .sb-pts { font-size: 11px; color: var(--muted); margin-top: 2px; }

  /* AMOUNT CONTROL */
  .amount-ctrl { display: flex; align-items: center; gap: 16px; background: var(--bg3); border: 1px solid var(--border); border-radius: 14px; padding: 8px; margin-bottom: 16px; }
  .amt-btn { background: var(--bg2); border: 1px solid var(--border); border-radius: 10px; width: 44px; height: 44px; font-size: 22px; cursor: pointer; color: var(--text); display: flex; align-items: center; justify-content: center; transition: background 0.1s; font-family: var(--font-body); flex-shrink: 0; }
  .amt-btn:active { background: var(--border); }
  .amt-val { flex: 1; text-align: center; font-family: var(--font-head); font-size: 32px; font-weight: 800; color: var(--accent); }
  .preset-row { display: flex; gap: 8px; margin-bottom: 16px; flex-wrap: wrap; }
  .preset-chip { background: var(--bg3); border: 1px solid var(--border); border-radius: 20px; padding: 6px 14px; font-size: 13px; font-weight: 600; cursor: pointer; color: var(--muted); transition: all 0.15s; font-family: var(--font-body); }
  .preset-chip:hover { border-color: var(--accent); color: var(--accent); }

  /* CONFIRM BTN */
  .btn-confirm { width: 100%; background: var(--accent); color: #0D0F14; border: none; border-radius: 12px; padding: 18px; font-family: var(--font-head); font-size: 17px; font-weight: 800; cursor: pointer; letter-spacing: 0.5px; transition: transform 0.1s; }
  .btn-confirm:active { transform: scale(0.98); }
  .btn-confirm.danger { background: var(--danger); color: white; }
  .btn-cancel { width: 100%; background: transparent; color: var(--muted); border: 1px solid var(--border); border-radius: 12px; padding: 14px; font-family: var(--font-head); font-size: 15px; font-weight: 700; cursor: pointer; margin-top: 8px; }

  /* TOAST */
  .toast { position: fixed; top: 80px; left: 50%; transform: translateX(-50%); background: var(--success); color: white; padding: 12px 24px; border-radius: 50px; font-weight: 700; font-size: 14px; z-index: 999; font-family: var(--font-head); animation: toastIn 0.3s cubic-bezier(.17,.67,.35,1); white-space: nowrap; box-shadow: 0 8px 24px rgba(0,0,0,0.4); }
  .toast.error { background: var(--danger); }
  @keyframes toastIn { from { opacity: 0; transform: translateX(-50%) translateY(-10px) } to { opacity: 1; transform: translateX(-50%) translateY(0) } }

  /* RANKINGS */
  .rank-tabs { display: flex; gap: 0; background: var(--bg3); border-radius: 12px; padding: 4px; margin-bottom: 20px; }
  .rank-tab { flex: 1; padding: 10px; text-align: center; border-radius: 9px; font-size: 13px; font-weight: 700; font-family: var(--font-head); cursor: pointer; color: var(--muted); transition: all 0.15s; border: none; background: none; }
  .rank-tab.active { background: var(--bg2); color: var(--accent); }
  .rank-item { display: flex; align-items: center; gap: 14px; background: var(--bg2); border: 1px solid var(--border); border-radius: 12px; padding: 14px 16px; margin-bottom: 8px; }
  .rank-pos { font-family: var(--font-head); font-size: 18px; font-weight: 800; color: var(--muted); width: 28px; text-align: center; }
  .rank-pos.gold   { color: #FFD700; }
  .rank-pos.silver { color: #C0C0C0; }
  .rank-pos.bronze { color: #CD7F32; }
  .rank-info { flex: 1; }
  .rank-name { font-size: 15px; font-weight: 600; }
  .rank-detail { font-size: 12px; color: var(--muted); margin-top: 2px; }
  .rank-pts { font-family: var(--font-head); font-size: 20px; font-weight: 800; color: var(--accent); }
  .team-dot { width: 12px; height: 12px; border-radius: 50%; flex-shrink: 0; }
  .progress-bar { height: 4px; background: var(--border); border-radius: 2px; margin-top: 6px; overflow: hidden; }
  .progress-fill { height: 100%; border-radius: 2px; background: var(--accent); transition: width 0.5s; }

  /* HISTORIAL */
  .tx-item { display: flex; gap: 12px; align-items: flex-start; background: var(--bg2); border: 1px solid var(--border); border-radius: 12px; padding: 14px; margin-bottom: 8px; }
  .tx-icon { font-size: 22px; flex-shrink: 0; margin-top: 2px; }
  .tx-info { flex: 1; }
  .tx-desc { font-size: 14px; font-weight: 600; }
  .tx-meta { font-size: 11px; color: var(--muted); margin-top: 3px; }
  .tx-amt { font-family: var(--font-head); font-size: 18px; font-weight: 800; color: var(--success); }
  .tx-amt.negative { color: var(--danger); }
  .tx-corrected { font-size: 10px; color: var(--accent2); background: #FF6B3520; border-radius: 4px; padding: 2px 6px; display: inline-block; margin-top: 3px; }

  /* PARTICIPANTS LIST */
  .participant-item { display: flex; align-items: center; gap: 12px; background: var(--bg2); border: 1px solid var(--border); border-radius: 12px; padding: 14px; margin-bottom: 8px; cursor: pointer; transition: border-color 0.15s; }
  .participant-item:active { border-color: var(--accent); }
  .p-avatar { width: 40px; height: 40px; border-radius: 50%; display: flex; align-items: center; justify-content: center; font-size: 16px; font-weight: 800; font-family: var(--font-head); flex-shrink: 0; }
  .p-info { flex: 1; }
  .p-name { font-size: 15px; font-weight: 600; }
  .p-detail { font-size: 12px; color: var(--muted); margin-top: 2px; }
  .p-pts { font-family: var(--font-head); font-size: 16px; font-weight: 800; color: var(--accent); }

  /* TEAM CARD */
  .team-card { border-radius: var(--radius); padding: 16px; margin-bottom: 10px; border: 1px solid transparent; }
  .team-header { display: flex; align-items: center; gap: 10px; margin-bottom: 8px; }
  .team-emoji { font-size: 24px; }
  .team-name { font-family: var(--font-head); font-size: 18px; font-weight: 800; }
  .team-pts-big { font-family: var(--font-head); font-size: 28px; font-weight: 800; }
  .team-members-count { font-size: 12px; color: var(--muted); }

  /* BANCO */
  .bank-icon { font-size: 48px; text-align: center; margin-bottom: 8px; }
  .balance-display { background: var(--bg3); border-radius: 14px; padding: 20px; text-align: center; margin-bottom: 20px; }
  .balance-label { font-size: 11px; color: var(--muted); text-transform: uppercase; letter-spacing: 2px; }
  .balance-val { font-family: var(--font-head); font-size: 42px; font-weight: 800; color: var(--accent); }

  /* FORMS */
  .form-field { margin-bottom: 16px; }
  .form-select { width: 100%; background: var(--bg3); border: 1px solid var(--border); border-radius: 10px; padding: 14px 16px; color: var(--text); font-family: var(--font-body); font-size: 15px; outline: none; appearance: none; }
  .form-select:focus { border-color: var(--accent); }

  /* SEARCH */
  .search-input { width: 100%; background: var(--bg3); border: 1px solid var(--border); border-radius: 12px; padding: 12px 16px; color: var(--text); font-family: var(--font-body); font-size: 15px; outline: none; margin-bottom: 16px; }
  .search-input:focus { border-color: var(--accent); }

  /* BADGE */
  .badge { display: inline-block; background: var(--bg3); border: 1px solid var(--border); border-radius: 20px; padding: 4px 10px; font-size: 11px; font-weight: 600; color: var(--muted); }
  .badge.admin { background: #F5C84220; border-color: var(--accent); color: var(--accent); }

  /* FILTERS */
  .filter-row { display: flex; gap: 8px; margin-bottom: 16px; overflow-x: auto; padding-bottom: 4px; }
  .filter-chip { flex-shrink: 0; background: var(--bg3); border: 1px solid var(--border); border-radius: 20px; padding: 7px 14px; font-size: 13px; font-weight: 600; cursor: pointer; color: var(--muted); font-family: var(--font-body); white-space: nowrap; transition: all 0.15s; }
  .filter-chip.active { background: #F5C84220; border-color: var(--accent); color: var(--accent); }

  /* EMPTY STATE */
  .empty { text-align: center; padding: 48px 24px; color: var(--muted); }
  .empty-icon { font-size: 48px; margin-bottom: 12px; }
  .empty-text { font-size: 15px; }

  /* DETAIL VIEW */
  .detail-header { background: var(--bg2); border: 1px solid var(--border); border-radius: var(--radius); padding: 20px; margin-bottom: 16px; text-align: center; }
  .detail-avatar { font-size: 48px; margin-bottom: 8px; }
  .detail-name { font-family: var(--font-head); font-size: 24px; font-weight: 800; }
  .stats-row { display: flex; gap: 10px; margin-top: 14px; }
  .stat-box { flex: 1; background: var(--bg3); border-radius: 10px; padding: 12px; text-align: center; }
  .stat-val { font-family: var(--font-head); font-size: 22px; font-weight: 800; color: var(--accent); }
  .stat-lbl { font-size: 10px; color: var(--muted); text-transform: uppercase; letter-spacing: 1px; margin-top: 2px; }

  /* DIVIDER */
  .divider { height: 1px; background: var(--border); margin: 16px 0; }

  /* ADMIN CATS */
  .cat-item { display: flex; align-items: center; gap: 12px; background: var(--bg2); border: 1px solid var(--border); border-radius: 12px; padding: 12px 14px; margin-bottom: 8px; }
  .cat-toggle { background: var(--bg3); border: 1px solid var(--border); border-radius: 8px; padding: 5px 10px; font-size: 12px; cursor: pointer; color: var(--muted); font-family: var(--font-body); }
  .cat-toggle.on { background: #2ECC7120; border-color: var(--success); color: var(--success); }

  .note-input { width: 100%; background: var(--bg3); border: 1px solid var(--border); border-radius: 10px; padding: 12px 14px; color: var(--text); font-family: var(--font-body); font-size: 14px; outline: none; resize: none; margin-bottom: 16px; }
  .note-input:focus { border-color: var(--accent); }
`;

// ─── HELPERS ─────────────────────────────────────────────────────────────────
const getInitials = name => name.split(" ").map(w => w[0]).join("").slice(0, 2).toUpperCase();
const getTeamColor = (teams, teamId) => teams.find(t => t.id === teamId)?.color || "#666";
const getTeamName  = (teams, teamId) => teams.find(t => t.id === teamId)?.name || "—";
const getCatName   = (cats, catId) => cats.find(c => c.id === catId)?.name || "—";
const formatTime   = d => new Date(d).toLocaleString("es-MX", { dateStyle: "short", timeStyle: "short" });
const posLabel     = (i) => i === 0 ? "gold" : i === 1 ? "silver" : i === 2 ? "bronze" : "";

// ─── TOAST ───────────────────────────────────────────────────────────────────
const Toast = ({ msg, type }) => <div className={`toast ${type === "error" ? "error" : ""}`}>{msg}</div>;

// ─── LOGIN ───────────────────────────────────────────────────────────────────
const Login = ({ coaches, onLogin }) => {
  const [email, setEmail] = useState("");
  const [pass,  setPass]  = useState("");
  const [error, setError] = useState("");
  const submit = () => {
    const coach = coaches.find(c => c.email === email && c.password === pass);
    if (coach) { onLogin(coach); } else { setError("Credenciales incorrectas"); }
  };
  return (
    <div className="login-wrap">
      <div className="login-bg" />
      <div className="login-logo">LTC</div>
      <div className="login-sub">Summer Camp · Coaches</div>
      <div className="login-card">
        {error && <div className="login-error">{error}</div>}
        <div className="field-label">Correo</div>
        <input className="field-input" type="email" placeholder="coach@ltc.mx" value={email}
          onChange={e => { setEmail(e.target.value); setError(""); }} onKeyDown={e => e.key === "Enter" && submit()} />
        <div className="field-label">Contraseña</div>
        <input className="field-input" type="password" placeholder="••••••••" value={pass}
          onChange={e => { setPass(e.target.value); setError(""); }} onKeyDown={e => e.key === "Enter" && submit()} />
        <button className="btn-primary" onClick={submit}>Entrar al campamento →</button>
      </div>
      <div style={{ marginTop: 24, fontSize: 12, color: "var(--muted)", textAlign: "center" }}>
        Demo: carlos@ltc.mx / ltc2025
      </div>
    </div>
  );
};

// ─── GIVE POINTS SHEET ───────────────────────────────────────────────────────
const GivePointsSheet = ({ type, participants, teams, categories, coach, onConfirm, onClose }) => {
  const [step, setStep] = useState(1); // 1=who, 2=category, 3=amount
  const [selectedId, setSelectedId] = useState(null);
  const [selectedCat, setSelectedCat] = useState(null);
  const [amount, setAmount] = useState(5);
  const [note, setNote] = useState("");
  const [search, setSearch] = useState("");

  const cats = categories.filter(c => c.type === type && c.active);
  const items = type === "personal"
    ? participants.filter(p => p.name.toLowerCase().includes(search.toLowerCase()))
    : teams;

  const selectedCatObj = cats.find(c => c.id === selectedCat);
  const selectedObj = type === "personal"
    ? participants.find(p => p.id === selectedId)
    : teams.find(t => t.id === selectedId);

  const stepBack = () => { if (step > 1) setStep(s => s - 1); else onClose(); };

  const confirm = () => {
    if (type === "personal") onConfirm(selectedId, selectedCat, amount, note);
    else onConfirm(selectedId, selectedCat, amount, note);
    onClose();
  };

  return (
    <div className="overlay" onClick={e => e.target === e.currentTarget && onClose()}>
      <div className="sheet">
        <div className="sheet-handle" />
        <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 4 }}>
          {step > 1 && (
            <button onClick={stepBack} style={{ background: "var(--bg3)", border: "1px solid var(--border)", borderRadius: 8, padding: "6px 10px", color: "var(--text)", cursor: "pointer", fontSize: 16 }}>←</button>
          )}
          <div>
            <div className="sheet-title">
              {type === "personal" ? "👤 Puntos Personales" : "🏆 Puntos por Equipo"}
            </div>
            <div className="sheet-sub" style={{ marginBottom: 0 }}>
              Paso {step} de 3 · {step === 1 ? (type === "personal" ? "¿A quién?" : "¿Qué equipo?") : step === 2 ? "¿Por qué?" : "¿Cuántos puntos?"}
            </div>
          </div>
        </div>
        <div className="divider" />

        {step === 1 && (
          <>
            {type === "personal" && (
              <input className="search-input" placeholder="🔍 Buscar participante..." value={search} onChange={e => setSearch(e.target.value)} />
            )}
            {items.map(item => (
              <div key={item.id}
                onClick={() => { setSelectedId(item.id); setStep(2); }}
                style={{ display: "flex", alignItems: "center", gap: 12, background: "var(--bg2)", border: `1px solid ${selectedId === item.id ? "var(--accent)" : "var(--border)"}`, borderRadius: 12, padding: "14px 16px", marginBottom: 8, cursor: "pointer" }}>
                {type === "personal" ? (
                  <>
                    <div className="p-avatar" style={{ background: getTeamColor(teams, item.teamId) + "30", color: getTeamColor(teams, item.teamId) }}>{getInitials(item.name)}</div>
                    <div style={{ flex: 1 }}>
                      <div style={{ fontWeight: 600, fontSize: 15 }}>{item.name}</div>
                      <div style={{ fontSize: 12, color: "var(--muted)" }}>{getTeamName(teams, item.teamId)} · {item.personalPoints} pts personales</div>
                    </div>
                  </>
                ) : (
                  <>
                    <div style={{ fontSize: 26 }}>{item.emoji}</div>
                    <div style={{ flex: 1 }}>
                      <div style={{ fontWeight: 700, fontFamily: "var(--font-head)", fontSize: 16 }}>{item.name}</div>
                      <div style={{ fontSize: 12, color: "var(--muted)" }}>{item.teamPoints} pts acumulados</div>
                    </div>
                    <div style={{ width: 12, height: 12, borderRadius: "50%", background: item.color }} />
                  </>
                )}
              </div>
            ))}
          </>
        )}

        {step === 2 && (
          <>
            <div style={{ fontSize: 13, color: "var(--muted)", marginBottom: 14 }}>
              Para: <strong style={{ color: "var(--text)" }}>{selectedObj?.name || selectedObj?.name}</strong>
            </div>
            <div className="selector-grid">
              {cats.map(cat => (
                <div key={cat.id} className={`sel-btn ${selectedCat === cat.id ? "selected" : ""}`}
                  onClick={() => { setSelectedCat(cat.id); setAmount(cat.defaultPts); setStep(3); }}>
                  <span className="sb-emoji">{cat.emoji}</span>
                  <div className="sb-name">{cat.name}</div>
                  <div className="sb-pts">{cat.defaultPts} pts</div>
                </div>
              ))}
            </div>
          </>
        )}

        {step === 3 && (
          <>
            <div style={{ fontSize: 13, color: "var(--muted)", marginBottom: 14 }}>
              <strong style={{ color: "var(--text)" }}>{selectedObj?.name}</strong> · {selectedCatObj?.emoji} {selectedCatObj?.name}
            </div>
            <div className="amount-ctrl">
              <button className="amt-btn" onClick={() => setAmount(a => Math.max(0, a - 1))}>−</button>
              <div className="amt-val">{amount}</div>
              <button className="amt-btn" onClick={() => setAmount(a => a + 1)}>+</button>
            </div>
            <div className="preset-row">
              {[1, 3, 5, 10, 15, 20].map(v => (
                <button key={v} className="preset-chip" onClick={() => setAmount(v)}>{v}</button>
              ))}
            </div>
            <textarea className="note-input" rows={2} placeholder="Nota opcional (ej: llegó primero al salón)..." value={note} onChange={e => setNote(e.target.value)} />
            <button className="btn-confirm" onClick={confirm}>
              ✓ Dar {amount} puntos a {selectedObj?.name}
            </button>
            <button className="btn-cancel" onClick={onClose}>Cancelar</button>
          </>
        )}
      </div>
    </div>
  );
};

// ─── BANK SHEET ──────────────────────────────────────────────────────────────
const BankSheet = ({ participants, teams, coach, onConfirm, onClose }) => {
  const [selectedId, setSelectedId] = useState(null);
  const [amount, setAmount] = useState(50);
  const [search, setSearch] = useState("");
  const [step, setStep] = useState(1);

  const filtered = participants.filter(p => p.name.toLowerCase().includes(search.toLowerCase()));
  const selected = participants.find(p => p.id === selectedId);

  const confirm = () => { onConfirm(selectedId, amount); onClose(); };

  return (
    <div className="overlay" onClick={e => e.target === e.currentTarget && onClose()}>
      <div className="sheet">
        <div className="sheet-handle" />
        <div className="sheet-title">🏦 Depósito al Banco</div>
        <div className="sheet-sub">{step === 1 ? "¿Quién deposita sus billetes?" : "¿Cuántos billetes deposita?"}</div>

        {step === 1 && (
          <>
            <input className="search-input" placeholder="🔍 Buscar participante..." value={search} onChange={e => setSearch(e.target.value)} />
            {filtered.map(p => (
              <div key={p.id} onClick={() => { setSelectedId(p.id); setStep(2); }}
                style={{ display: "flex", alignItems: "center", gap: 12, background: "var(--bg2)", border: `1px solid var(--border)`, borderRadius: 12, padding: "14px 16px", marginBottom: 8, cursor: "pointer" }}>
                <div className="p-avatar" style={{ background: getTeamColor(teams, p.teamId) + "30", color: getTeamColor(teams, p.teamId) }}>{getInitials(p.name)}</div>
                <div style={{ flex: 1 }}>
                  <div style={{ fontWeight: 600 }}>{p.name}</div>
                  <div style={{ fontSize: 12, color: "var(--muted)" }}>Saldo actual: <strong style={{ color: "var(--accent)" }}>{p.bankBalance}</strong> billetes</div>
                </div>
              </div>
            ))}
          </>
        )}

        {step === 2 && selected && (
          <>
            <div className="balance-display">
              <div className="bank-icon">💵</div>
              <div className="balance-label">Saldo actual de {selected.name}</div>
              <div className="balance-val">{selected.bankBalance}</div>
            </div>
            <div style={{ fontSize: 13, color: "var(--muted)", marginBottom: 12 }}>Billetes físicos a depositar:</div>
            <div className="amount-ctrl">
              <button className="amt-btn" onClick={() => setAmount(a => Math.max(0, a - 10))}>−</button>
              <div className="amt-val">{amount}</div>
              <button className="amt-btn" onClick={() => setAmount(a => a + 10)}>+</button>
            </div>
            <div className="preset-row">
              {[10, 20, 50, 100, 200, 500].map(v => (
                <button key={v} className="preset-chip" onClick={() => setAmount(v)}>{v}</button>
              ))}
            </div>
            <button className="btn-confirm" onClick={confirm}>
              🏦 Depositar {amount} billetes
            </button>
            <button className="btn-cancel" onClick={() => setStep(1)}>← Cambiar participante</button>
          </>
        )}
      </div>
    </div>
  );
};

// ─── DASHBOARD ───────────────────────────────────────────────────────────────
const Dashboard = ({ store, coach, onAction }) => {
  const { participants, teams, transactions } = store;
  const today = transactions.filter(tx => new Date(tx.createdAt).toDateString() === new Date().toDateString());
  const topTeam = [...teams].sort((a, b) => b.teamPoints - a.teamPoints)[0];
  const topPerson = [...participants].sort((a, b) => b.personalPoints - a.personalPoints)[0];

  return (
    <div className="content">
      <div className="section-title">Hola, {coach.name.split(" ")[1] || coach.name.split(" ")[0]} 👋</div>
      <div className="section-sub">Panel del campamento · LTC {new Date().getFullYear()}</div>

      <div className="dash-grid">
        <div className="dash-tile">
          <div className="dash-tile-val">{participants.length}</div>
          <div className="dash-tile-label">Participantes</div>
        </div>
        <div className="dash-tile">
          <div className="dash-tile-val">{teams.length}</div>
          <div className="dash-tile-label">Equipos</div>
        </div>
        <div className="dash-tile">
          <div className="dash-tile-val">{today.length}</div>
          <div className="dash-tile-label">Movs. hoy</div>
        </div>
        <div className="dash-tile">
          <div className="dash-tile-val">{transactions.length}</div>
          <div className="dash-tile-label">Total movs.</div>
        </div>
      </div>

      {topTeam && (
        <div className="card" style={{ borderColor: topTeam.color + "60", background: topTeam.color + "10", marginBottom: 16 }}>
          <div style={{ fontSize: 12, color: "var(--muted)", marginBottom: 4 }}>🏆 Equipo líder</div>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <span style={{ fontSize: 28 }}>{topTeam.emoji}</span>
            <div>
              <div style={{ fontFamily: "var(--font-head)", fontSize: 20, fontWeight: 800, color: topTeam.color }}>{topTeam.name}</div>
              <div style={{ fontSize: 13, color: "var(--muted)" }}>{topTeam.teamPoints} puntos</div>
            </div>
          </div>
        </div>
      )}

      <div style={{ fontFamily: "var(--font-head)", fontSize: 14, fontWeight: 700, color: "var(--muted)", letterSpacing: 2, textTransform: "uppercase", marginBottom: 12 }}>Acciones rápidas</div>

      <button className="quick-btn accent-border" onClick={() => onAction("personal")}>
        <span className="qb-icon">👤</span>
        <div>
          <div className="qb-title">Puntos Personales</div>
          <div className="qb-sub">Asignar a un participante</div>
        </div>
        <span style={{ color: "var(--accent)", fontSize: 20 }}>→</span>
      </button>

      <button className="quick-btn accent2-border" onClick={() => onAction("team")}>
        <span className="qb-icon">🏆</span>
        <div>
          <div className="qb-title">Puntos por Equipo</div>
          <div className="qb-sub">Asignar a un equipo completo</div>
        </div>
        <span style={{ color: "var(--accent2)", fontSize: 20 }}>→</span>
      </button>

      <button className="quick-btn" onClick={() => onAction("bank")}>
        <span className="qb-icon">🏦</span>
        <div>
          <div className="qb-title">Depósito al Banco</div>
          <div className="qb-sub">Canjear billetes físicos</div>
        </div>
        <span style={{ color: "var(--muted)", fontSize: 20 }}>→</span>
      </button>

      {transactions.slice(0, 3).length > 0 && (
        <>
          <div className="divider" />
          <div style={{ fontFamily: "var(--font-head)", fontSize: 14, fontWeight: 700, color: "var(--muted)", letterSpacing: 2, textTransform: "uppercase", marginBottom: 12 }}>Últimos movimientos</div>
          {transactions.slice(0, 3).map(tx => (
            <TxItem key={tx.id} tx={tx} store={store} compact />
          ))}
        </>
      )}
    </div>
  );
};

// ─── TX ITEM ─────────────────────────────────────────────────────────────────
const TxItem = ({ tx, store, onEdit, compact }) => {
  const { participants, teams, categories, coaches } = store;
  const p    = participants.find(x => x.id === tx.participantId);
  const t    = teams.find(x => x.id === tx.teamId);
  const cat  = categories.find(x => x.id === tx.categoryId);
  const coach = coaches.find(x => x.id === tx.coachId);

  const icons = { personal_points: cat?.emoji || "⭐", team_points: "🏆", bank_deposit: "🏦", correction: "✏️" };
  const desc = tx.type === "bank_deposit"
    ? `Depósito bancario — ${p?.name}`
    : tx.type === "personal_points"
    ? `${cat?.name || "Puntos"} — ${p?.name}`
    : `${cat?.name || "Puntos"} — ${t?.name}`;

  return (
    <div className="tx-item">
      <div className="tx-icon">{icons[tx.type] || "📝"}</div>
      <div className="tx-info">
        <div className="tx-desc">{desc}</div>
        <div className="tx-meta">{coach?.name} · {formatTime(tx.createdAt)}</div>
        {tx.note && <div className="tx-meta" style={{ fontStyle: "italic" }}>"{tx.note}"</div>}
        {tx.corrected && <span className="tx-corrected">Corregido</span>}
      </div>
      <div>
        <div className={`tx-amt ${tx.amount < 0 ? "negative" : ""}`}>+{tx.amount}</div>
        {!compact && onEdit && <button onClick={() => onEdit(tx)} style={{ display: "block", marginTop: 6, background: "var(--bg3)", border: "1px solid var(--border)", borderRadius: 6, padding: "3px 8px", fontSize: 11, cursor: "pointer", color: "var(--muted)", fontFamily: "var(--font-body)" }}>Editar</button>}
      </div>
    </div>
  );
};

// ─── HISTORIAL ───────────────────────────────────────────────────────────────
const Historial = ({ store, coach }) => {
  const { transactions, coaches } = store;
  const [filter, setFilter] = useState("all");
  const [editTx, setEditTx] = useState(null);
  const [newAmt, setNewAmt] = useState(0);
  const [reason, setReason] = useState("");

  const filters = [
    { key: "all", label: "Todo" },
    { key: "personal_points", label: "Personales" },
    { key: "team_points", label: "Equipos" },
    { key: "bank_deposit", label: "Banco" },
  ];

  const shown = filter === "all" ? transactions : transactions.filter(tx => tx.type === filter);

  const handleEdit = (tx) => { setEditTx(tx); setNewAmt(tx.amount); setReason(""); };
  const confirmEdit = () => {
    store.correctTransaction(editTx.id, parseInt(newAmt), coach.id, reason);
    setEditTx(null);
  };

  return (
    <div className="content">
      <div className="section-title">Historial</div>
      <div className="section-sub">{transactions.length} movimientos registrados</div>

      <div className="filter-row">
        {filters.map(f => (
          <button key={f.key} className={`filter-chip ${filter === f.key ? "active" : ""}`} onClick={() => setFilter(f.key)}>{f.label}</button>
        ))}
      </div>

      {shown.length === 0
        ? <div className="empty"><div className="empty-icon">📭</div><div className="empty-text">Sin movimientos aún</div></div>
        : shown.map(tx => <TxItem key={tx.id} tx={tx} store={store} onEdit={coach.role === "admin" ? handleEdit : null} />)
      }

      {editTx && (
        <div className="overlay" onClick={e => e.target === e.currentTarget && setEditTx(null)}>
          <div className="sheet">
            <div className="sheet-handle" />
            <div className="sheet-title">✏️ Corregir movimiento</div>
            <div className="sheet-sub">Solo admins pueden corregir puntos</div>
            <div style={{ marginBottom: 16 }}>
              <div style={{ fontSize: 13, color: "var(--muted)", marginBottom: 8 }}>Nuevo valor de puntos:</div>
              <div className="amount-ctrl">
                <button className="amt-btn" onClick={() => setNewAmt(a => Math.max(0, a - 1))}>−</button>
                <div className="amt-val">{newAmt}</div>
                <button className="amt-btn" onClick={() => setNewAmt(a => a + 1)}>+</button>
              </div>
            </div>
            <div style={{ marginBottom: 16 }}>
              <div style={{ fontSize: 13, color: "var(--muted)", marginBottom: 8 }}>Motivo de corrección:</div>
              <input className="field-input" style={{ marginBottom: 0 }} placeholder="¿Por qué se corrige?" value={reason} onChange={e => setReason(e.target.value)} />
            </div>
            <button className="btn-confirm" onClick={confirmEdit}>Guardar corrección</button>
            <button className="btn-cancel" onClick={() => setEditTx(null)}>Cancelar</button>
          </div>
        </div>
      )}
    </div>
  );
};

// ─── RANKINGS ────────────────────────────────────────────────────────────────
const Rankings = ({ store }) => {
  const { participants, teams, transactions } = store;
  const [tab, setTab] = useState("teams");

  const sortedTeams = [...teams].sort((a, b) => b.teamPoints - a.teamPoints);
  const sortedPersonal = [...participants].sort((a, b) => (b.personalPoints + b.bankBalance) - (a.personalPoints + a.bankBalance));
  const maxTeamPts = sortedTeams[0]?.teamPoints || 1;
  const maxPPts    = sortedPersonal[0] ? (sortedPersonal[0].personalPoints + sortedPersonal[0].bankBalance) || 1 : 1;

  return (
    <div className="content">
      <div className="section-title">Rankings</div>
      <div className="section-sub">Clasificación actual del LTC</div>

      <div className="rank-tabs">
        <button className={`rank-tab ${tab === "teams" ? "active" : ""}`} onClick={() => setTab("teams")}>🏆 Equipos</button>
        <button className={`rank-tab ${tab === "personal" ? "active" : ""}`} onClick={() => setTab("personal")}>👤 Individuales</button>
      </div>

      {tab === "teams" && sortedTeams.map((team, i) => (
        <div key={team.id} className="rank-item" style={{ borderColor: i === 0 ? team.color + "80" : "var(--border)" }}>
          <div className={`rank-pos ${posLabel(i)}`}>{i + 1}</div>
          <div style={{ fontSize: 24 }}>{team.emoji}</div>
          <div className="rank-info">
            <div className="rank-name" style={{ color: i === 0 ? team.color : "var(--text)" }}>{team.name}</div>
            <div className="progress-bar">
              <div className="progress-fill" style={{ width: `${(team.teamPoints / maxTeamPts) * 100}%`, background: team.color }} />
            </div>
          </div>
          <div className="rank-pts" style={{ color: i === 0 ? team.color : "var(--accent)" }}>{team.teamPoints}</div>
        </div>
      ))}

      {tab === "personal" && sortedPersonal.map((p, i) => {
        const total = p.personalPoints + p.bankBalance;
        const teamColor = getTeamColor(teams, p.teamId);
        return (
          <div key={p.id} className="rank-item">
            <div className={`rank-pos ${posLabel(i)}`}>{i + 1}</div>
            <div className="p-avatar" style={{ background: teamColor + "30", color: teamColor, width: 36, height: 36, borderRadius: "50%", display: "flex", alignItems: "center", justifyContent: "center", fontFamily: "var(--font-head)", fontWeight: 800, fontSize: 13 }}>{getInitials(p.name)}</div>
            <div className="rank-info">
              <div className="rank-name">{p.name}</div>
              <div className="rank-detail">{getTeamName(teams, p.teamId)} · banco: {p.bankBalance}</div>
              <div className="progress-bar">
                <div className="progress-fill" style={{ width: `${(total / maxPPts) * 100}%` }} />
              </div>
            </div>
            <div className="rank-pts">{total}</div>
          </div>
        );
      })}
    </div>
  );
};

// ─── PARTICIPANTES ────────────────────────────────────────────────────────────
const Participantes = ({ store, coach }) => {
  const { participants, teams, transactions, categories } = store;
  const [search, setSearch] = useState("");
  const [teamFilter, setTeamFilter] = useState(null);
  const [detail, setDetail] = useState(null);
  const [showAdd, setShowAdd] = useState(false);
  const [newName, setNewName] = useState("");
  const [newTeam, setNewTeam] = useState(teams[0]?.id || "");

  const filtered = participants
    .filter(p => p.name.toLowerCase().includes(search.toLowerCase()))
    .filter(p => !teamFilter || p.teamId === teamFilter)
    .sort((a, b) => (b.personalPoints + b.bankBalance) - (a.personalPoints + a.bankBalance));

  const addParticipant = () => {
    if (!newName.trim()) return;
    store.addParticipant(newName.trim(), newTeam);
    setNewName(""); setShowAdd(false);
  };

  if (detail) {
    const p = participants.find(x => x.id === detail);
    if (!p) { setDetail(null); return null; }
    const pTxs = transactions.filter(tx => tx.participantId === p.id);
    const teamColor = getTeamColor(teams, p.teamId);
    return (
      <div className="content">
        <button onClick={() => setDetail(null)} style={{ background: "var(--bg2)", border: "1px solid var(--border)", borderRadius: 8, padding: "8px 14px", color: "var(--text)", cursor: "pointer", marginBottom: 16, fontFamily: "var(--font-body)" }}>← Volver</button>
        <div className="detail-header">
          <div className="detail-avatar">
            <div className="p-avatar" style={{ background: teamColor + "30", color: teamColor, width: 64, height: 64, borderRadius: "50%", display: "flex", alignItems: "center", justifyContent: "center", fontFamily: "var(--font-head)", fontWeight: 800, fontSize: 22, margin: "0 auto" }}>{getInitials(p.name)}</div>
          </div>
          <div className="detail-name">{p.name}</div>
          <div style={{ fontSize: 13, color: "var(--muted)", marginTop: 4 }}>{getTeamName(teams, p.teamId)}</div>
          <div className="stats-row">
            <div className="stat-box"><div className="stat-val">{p.personalPoints}</div><div className="stat-lbl">Personales</div></div>
            <div className="stat-box"><div className="stat-val" style={{ color: "var(--success)" }}>{p.bankBalance}</div><div className="stat-lbl">Banco</div></div>
            <div className="stat-box"><div className="stat-val">{p.personalPoints + p.bankBalance}</div><div className="stat-lbl">Total</div></div>
          </div>
        </div>
        <div style={{ fontFamily: "var(--font-head)", fontSize: 14, fontWeight: 700, color: "var(--muted)", letterSpacing: 2, textTransform: "uppercase", marginBottom: 12 }}>Historial de {p.name.split(" ")[0]}</div>
        {pTxs.length === 0
          ? <div className="empty"><div className="empty-icon">📭</div><div className="empty-text">Sin movimientos aún</div></div>
          : pTxs.map(tx => <TxItem key={tx.id} tx={tx} store={store} compact />)
        }
      </div>
    );
  }

  return (
    <div className="content">
      <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", marginBottom: 4 }}>
        <div>
          <div className="section-title">Participantes</div>
          <div className="section-sub">{participants.length} registrados</div>
        </div>
        {coach.role === "admin" && (
          <button onClick={() => setShowAdd(true)} style={{ background: "var(--accent)", color: "#0D0F14", border: "none", borderRadius: 10, padding: "10px 16px", fontFamily: "var(--font-head)", fontWeight: 700, fontSize: 14, cursor: "pointer" }}>+ Agregar</button>
        )}
      </div>

      <input className="search-input" placeholder="🔍 Buscar participante..." value={search} onChange={e => setSearch(e.target.value)} />

      <div className="filter-row">
        <button className={`filter-chip ${!teamFilter ? "active" : ""}`} onClick={() => setTeamFilter(null)}>Todos</button>
        {teams.map(t => (
          <button key={t.id} className={`filter-chip ${teamFilter === t.id ? "active" : ""}`} onClick={() => setTeamFilter(teamFilter === t.id ? null : t.id)}>
            {t.emoji} {t.name}
          </button>
        ))}
      </div>

      {filtered.map(p => {
        const teamColor = getTeamColor(teams, p.teamId);
        return (
          <div key={p.id} className="participant-item" onClick={() => setDetail(p.id)}>
            <div className="p-avatar" style={{ background: teamColor + "30", color: teamColor }}>{getInitials(p.name)}</div>
            <div className="p-info">
              <div className="p-name">{p.name}</div>
              <div className="p-detail">{getTeamName(teams, p.teamId)} · 🏦 {p.bankBalance}</div>
            </div>
            <div className="p-pts">{p.personalPoints + p.bankBalance}</div>
          </div>
        );
      })}

      {showAdd && (
        <div className="overlay" onClick={e => e.target === e.currentTarget && setShowAdd(false)}>
          <div className="sheet">
            <div className="sheet-handle" />
            <div className="sheet-title">Agregar Participante</div>
            <div className="form-field">
              <div className="field-label">Nombre completo</div>
              <input className="field-input" placeholder="Nombre Apellido" value={newName} onChange={e => setNewName(e.target.value)} />
            </div>
            <div className="form-field">
              <div className="field-label">Equipo</div>
              <select className="form-select" value={newTeam} onChange={e => setNewTeam(parseInt(e.target.value))}>
                {teams.map(t => <option key={t.id} value={t.id}>{t.emoji} {t.name}</option>)}
              </select>
            </div>
            <button className="btn-confirm" onClick={addParticipant}>Agregar participante</button>
            <button className="btn-cancel" onClick={() => setShowAdd(false)}>Cancelar</button>
          </div>
        </div>
      )}
    </div>
  );
};

// ─── EQUIPOS ─────────────────────────────────────────────────────────────────
const Equipos = ({ store, coach }) => {
  const { teams, participants, categories, transactions } = store;
  const [showAdd, setShowAdd] = useState(false);
  const [newName, setNewName] = useState("");
  const [newColor, setNewColor] = useState("#4A90E2");
  const [newEmoji, setNewEmoji] = useState("⚡");

  const sortedTeams = [...teams].sort((a, b) => b.teamPoints - a.teamPoints);

  const addTeam = () => {
    if (!newName.trim()) return;
    store.addTeam(newName.trim(), newColor, newEmoji);
    setNewName(""); setShowAdd(false);
  };

  return (
    <div className="content">
      <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", marginBottom: 4 }}>
        <div>
          <div className="section-title">Equipos</div>
          <div className="section-sub">{teams.length} equipos · {participants.length} participantes</div>
        </div>
        {coach.role === "admin" && (
          <button onClick={() => setShowAdd(true)} style={{ background: "var(--accent)", color: "#0D0F14", border: "none", borderRadius: 10, padding: "10px 16px", fontFamily: "var(--font-head)", fontWeight: 700, fontSize: 14, cursor: "pointer" }}>+ Equipo</button>
        )}
      </div>

      {sortedTeams.map((team, i) => {
        const members = participants.filter(p => p.teamId === team.id);
        const teamTxs = transactions.filter(tx => tx.teamId === team.id);
        return (
          <div key={team.id} className="team-card" style={{ background: team.color + "12", borderColor: i === 0 ? team.color + "80" : team.color + "30" }}>
            <div className="team-header">
              <span className="team-emoji">{team.emoji}</span>
              <div style={{ flex: 1 }}>
                <div className="team-name" style={{ color: team.color }}>{team.name}</div>
                <div className="team-members-count">{members.length} integrantes · {teamTxs.length} movimientos</div>
              </div>
              {i === 0 && <span style={{ fontSize: 20 }}>👑</span>}
            </div>
            <div className="team-pts-big" style={{ color: team.color }}>{team.teamPoints} <span style={{ fontSize: 16, color: "var(--muted)", fontFamily: "var(--font-body)", fontWeight: 400 }}>pts</span></div>
            <div className="divider" style={{ margin: "12px 0" }} />
            <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
              {members.map(m => (
                <div key={m.id} style={{ background: team.color + "20", border: `1px solid ${team.color}40`, borderRadius: 8, padding: "4px 10px", fontSize: 12, color: team.color, fontWeight: 600 }}>
                  {m.name.split(" ")[0]} · {m.personalPoints + m.bankBalance}
                </div>
              ))}
            </div>
          </div>
        );
      })}

      {showAdd && (
        <div className="overlay" onClick={e => e.target === e.currentTarget && setShowAdd(false)}>
          <div className="sheet">
            <div className="sheet-handle" />
            <div className="sheet-title">Nuevo Equipo</div>
            <div className="form-field">
              <div className="field-label">Nombre del equipo</div>
              <input className="field-input" placeholder="Ej: Panteras" value={newName} onChange={e => setNewName(e.target.value)} />
            </div>
            <div className="form-field">
              <div className="field-label">Emoji / ícono</div>
              <input className="field-input" placeholder="🦁" value={newEmoji} onChange={e => setNewEmoji(e.target.value)} />
            </div>
            <div className="form-field">
              <div className="field-label">Color</div>
              <input type="color" className="field-input" style={{ height: 48, padding: 4, cursor: "pointer" }} value={newColor} onChange={e => setNewColor(e.target.value)} />
            </div>
            <button className="btn-confirm" onClick={addTeam}>Crear equipo</button>
            <button className="btn-cancel" onClick={() => setShowAdd(false)}>Cancelar</button>
          </div>
        </div>
      )}
    </div>
  );
};

// ─── ADMIN ───────────────────────────────────────────────────────────────────
const Admin = ({ store, coach }) => {
  const { categories } = store;
  const [showAddCat, setShowAddCat] = useState(false);
  const [catName, setCatName] = useState("");
  const [catType, setCatType] = useState("personal");
  const [catPts, setCatPts]   = useState("5");
  const [catEmoji, setCatEmoji] = useState("⭐");

  if (coach.role !== "admin") return (
    <div className="content">
      <div className="empty">
        <div className="empty-icon">🔒</div>
        <div className="empty-text">Solo admins pueden ver esta sección</div>
      </div>
    </div>
  );

  const addCat = () => {
    if (!catName.trim()) return;
    store.addCategory(catName.trim(), catType, catPts, catEmoji);
    setCatName(""); setShowAddCat(false);
  };

  const personal = categories.filter(c => c.type === "personal");
  const team     = categories.filter(c => c.type === "team");

  return (
    <div className="content">
      <div className="section-title">Admin</div>
      <div className="section-sub">Gestión de categorías y configuración</div>

      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
        <div style={{ fontFamily: "var(--font-head)", fontSize: 14, fontWeight: 700, color: "var(--muted)", letterSpacing: 2, textTransform: "uppercase" }}>Categorías</div>
        <button onClick={() => setShowAddCat(true)} style={{ background: "var(--accent)", color: "#0D0F14", border: "none", borderRadius: 8, padding: "8px 14px", fontFamily: "var(--font-head)", fontWeight: 700, fontSize: 13, cursor: "pointer" }}>+ Nueva</button>
      </div>

      <div style={{ fontSize: 12, color: "var(--accent)", textTransform: "uppercase", letterSpacing: 1.5, marginBottom: 8, fontWeight: 700 }}>👤 Personales</div>
      {personal.map(c => (
        <div key={c.id} className="cat-item">
          <span style={{ fontSize: 20 }}>{c.emoji}</span>
          <div style={{ flex: 1 }}>
            <div style={{ fontWeight: 600, fontSize: 14 }}>{c.name}</div>
            <div style={{ fontSize: 12, color: "var(--muted)" }}>{c.defaultPts} pts por defecto</div>
          </div>
          <button className={`cat-toggle ${c.active ? "on" : ""}`} onClick={() => store.toggleCategory(c.id)}>
            {c.active ? "Activa" : "Inactiva"}
          </button>
        </div>
      ))}

      <div style={{ fontSize: 12, color: "var(--accent2)", textTransform: "uppercase", letterSpacing: 1.5, marginBottom: 8, marginTop: 16, fontWeight: 700 }}>🏆 Equipos</div>
      {team.map(c => (
        <div key={c.id} className="cat-item">
          <span style={{ fontSize: 20 }}>{c.emoji}</span>
          <div style={{ flex: 1 }}>
            <div style={{ fontWeight: 600, fontSize: 14 }}>{c.name}</div>
            <div style={{ fontSize: 12, color: "var(--muted)" }}>{c.defaultPts} pts por defecto</div>
          </div>
          <button className={`cat-toggle ${c.active ? "on" : ""}`} onClick={() => store.toggleCategory(c.id)}>
            {c.active ? "Activa" : "Inactiva"}
          </button>
        </div>
      ))}

      {showAddCat && (
        <div className="overlay" onClick={e => e.target === e.currentTarget && setShowAddCat(false)}>
          <div className="sheet">
            <div className="sheet-handle" />
            <div className="sheet-title">Nueva Categoría</div>
            <div className="form-field">
              <div className="field-label">Nombre</div>
              <input className="field-input" placeholder="Ej: Participación en misa" value={catName} onChange={e => setCatName(e.target.value)} />
            </div>
            <div className="form-field">
              <div className="field-label">Tipo</div>
              <select className="form-select" value={catType} onChange={e => setCatType(e.target.value)}>
                <option value="personal">Personal</option>
                <option value="team">Equipo</option>
              </select>
            </div>
            <div className="form-field">
              <div className="field-label">Puntos por defecto</div>
              <input className="field-input" type="number" placeholder="5" value={catPts} onChange={e => setCatPts(e.target.value)} />
            </div>
            <div className="form-field">
              <div className="field-label">Emoji</div>
              <input className="field-input" placeholder="⭐" value={catEmoji} onChange={e => setCatEmoji(e.target.value)} />
            </div>
            <button className="btn-confirm" onClick={addCat}>Crear categoría</button>
            <button className="btn-cancel" onClick={() => setShowAddCat(false)}>Cancelar</button>
          </div>
        </div>
      )}
    </div>
  );
};

// ─── MAIN APP ─────────────────────────────────────────────────────────────────
export default function LTCApp() {
  const store = useStore();
  const [coach, setCoach] = useState(null);
  const [tab, setTab] = useState("dashboard");
  const [sheet, setSheet] = useState(null); // "personal" | "team" | "bank"
  const [toast, setToast] = useState(null);

  const showToast = useCallback((msg, type = "success") => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 2200);
  }, []);

  const handleAction = (action) => setSheet(action);

  const handleGivePersonal = (participantId, categoryId, amount, note) => {
    store.givePersonalPoints(participantId, categoryId, amount, coach.id, note);
    const p = store.participants.find(x => x.id === participantId);
    const c = store.categories.find(x => x.id === categoryId);
    showToast(`${c?.emoji} +${amount} a ${p?.name.split(" ")[0]}`);
  };

  const handleGiveTeam = (teamId, categoryId, amount, note) => {
    store.giveTeamPoints(teamId, categoryId, amount, coach.id, note);
    const t = store.teams.find(x => x.id === teamId);
    const c = store.categories.find(x => x.id === categoryId);
    showToast(`${c?.emoji} +${amount} al equipo ${t?.name}`);
  };

  const handleDeposit = (participantId, amount) => {
    store.depositBank(participantId, amount, coach.id);
    const p = store.participants.find(x => x.id === participantId);
    showToast(`🏦 ${amount} billetes depositados para ${p?.name.split(" ")[0]}`);
  };

  if (!coach) return (
    <>
      <style>{css}</style>
      <Login coaches={store.coaches} onLogin={setCoach} />
    </>
  );

  const navItems = [
    { key: "dashboard",     icon: "⚡", label: "Inicio" },
    { key: "rankings",      icon: "🏆", label: "Ranking" },
    { key: "participantes", icon: "👤", label: "Alumnos" },
    { key: "equipos",       icon: "🛡️",  label: "Equipos" },
    { key: "historial",     icon: "📋", label: "Historial" },
    { key: "admin",         icon: "⚙️",  label: "Admin" },
  ];

  return (
    <>
      <style>{css}</style>
      <div className="app">
        <div className="header">
          <div className="header-logo">LTC</div>
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <div className="header-coach">
              <strong>{coach.name}</strong>
              <span className={`badge ${coach.role === "admin" ? "admin" : ""}`}>{coach.role}</span>
            </div>
            <button className="btn-logout" onClick={() => setCoach(null)}>Salir</button>
          </div>
        </div>

        {tab === "dashboard"     && <Dashboard     store={store} coach={coach} onAction={handleAction} />}
        {tab === "rankings"      && <Rankings       store={store} />}
        {tab === "participantes" && <Participantes  store={store} coach={coach} />}
        {tab === "equipos"       && <Equipos        store={store} coach={coach} />}
        {tab === "historial"     && <Historial      store={store} coach={coach} />}
        {tab === "admin"         && <Admin          store={store} coach={coach} />}

        <nav className="nav">
          {navItems.map(n => (
            <button key={n.key} className={`nav-btn ${tab === n.key ? "active" : ""}`} onClick={() => setTab(n.key)}>
              <span className="icon">{n.icon}</span>
              {n.label}
            </button>
          ))}
        </nav>

        {sheet === "personal" && (
          <GivePointsSheet type="personal" participants={store.participants} teams={store.teams} categories={store.categories} coach={coach} onConfirm={handleGivePersonal} onClose={() => setSheet(null)} />
        )}
        {sheet === "team" && (
          <GivePointsSheet type="team" participants={store.participants} teams={store.teams} categories={store.categories} coach={coach} onConfirm={handleGiveTeam} onClose={() => setSheet(null)} />
        )}
        {sheet === "bank" && (
          <BankSheet participants={store.participants} teams={store.teams} coach={coach} onConfirm={handleDeposit} onClose={() => setSheet(null)} />
        )}

        {toast && <Toast msg={toast.msg} type={toast.type} />}
      </div>
    </>
  );
}
