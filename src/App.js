/* eslint-disable no-unused-vars */
import { useState, useCallback, useEffect } from "react";
import { createClient } from "@supabase/supabase-js";

const supabase = createClient(
  process.env.REACT_APP_SUPABASE_URL,
  process.env.REACT_APP_SUPABASE_ANON_KEY
);

// ── DB (snake_case) → App (camelCase) ──────────────────────────────────────
const toCoach       = r => ({ id: r.id, name: r.name, email: r.email, password: r.password, role: r.role });
const toTeam        = r => ({ id: r.id, name: r.name, color: r.color, emoji: r.emoji, teamPoints: r.team_points });
const toParticipant = r => ({ id: r.id, name: r.name, teamId: r.team_id, personalPoints: r.personal_points, bankBalance: r.bank_balance });
const toCategory    = r => ({ id: r.id, name: r.name, type: r.type, defaultPts: r.default_pts, active: r.active, emoji: r.emoji });
const toTx          = r => ({ id: r.id, type: r.type, participantId: r.participant_id, categoryId: r.category_id, teamId: r.team_id, amount: r.amount, coachId: r.coach_id, note: r.note || "", createdAt: r.created_at, corrected: r.corrected, correctionNote: r.correction_note, correctedBy: r.corrected_by });

const useStore = () => {
  const [coaches,      setCoaches]      = useState([]);
  const [teams,        setTeams]        = useState([]);
  const [participants, setParticipants] = useState([]);
  const [categories,   setCategories]   = useState([]);
  const [transactions, setTransactions] = useState([]);
  const [loading,      setLoading]      = useState(true);

  // ── Carga inicial ──────────────────────────────────────────────────────────
  useEffect(() => {
    Promise.all([
      supabase.from("coaches").select("*").order("id"),
      supabase.from("teams").select("*").order("id"),
      supabase.from("participants").select("*").order("id"),
      supabase.from("categories").select("*").order("id"),
      supabase.from("transactions").select("*").order("created_at", { ascending: false }),
    ]).then(([c, t, p, cat, tx]) => {
      setCoaches((c.data || []).map(toCoach));
      setTeams((t.data || []).map(toTeam));
      setParticipants((p.data || []).map(toParticipant));
      setCategories((cat.data || []).map(toCategory));
      setTransactions((tx.data || []).map(toTx));
      setLoading(false);
    });
  }, []);

  // ── Tiempo real: todos los coaches ven los cambios al instante ─────────────
  useEffect(() => {
    const channel = supabase.channel("ltc-realtime")
      .on("postgres_changes", { event: "*", schema: "public", table: "teams" }, async () => {
        const { data } = await supabase.from("teams").select("*").order("id");
        if (data) setTeams(data.map(toTeam));
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "participants" }, async () => {
        const { data } = await supabase.from("participants").select("*").order("id");
        if (data) setParticipants(data.map(toParticipant));
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "transactions" }, async () => {
        const { data } = await supabase.from("transactions").select("*").order("created_at", { ascending: false });
        if (data) setTransactions(data.map(toTx));
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "categories" }, async () => {
        const { data } = await supabase.from("categories").select("*").order("id");
        if (data) setCategories(data.map(toCategory));
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "coaches" }, async () => {
        const { data } = await supabase.from("coaches").select("*").order("id");
        if (data) setCoaches(data.map(toCoach));
      })
      .subscribe();

    return () => { supabase.removeChannel(channel); };
  }, []);

  // ── Puntos personales ──────────────────────────────────────────────────────
  const givePersonalPoints = useCallback(async (participantId, categoryId, amount, coachId, note = "") => {
    const p = participants.find(x => x.id === participantId);
    if (!p) return;
    setParticipants(prev => prev.map(x => x.id === participantId ? { ...x, personalPoints: x.personalPoints + amount } : x));
    await Promise.all([
      supabase.from("participants").update({ personal_points: p.personalPoints + amount }).eq("id", participantId),
      supabase.from("transactions").insert({ type: "personal_points", participant_id: participantId, category_id: categoryId, amount, coach_id: coachId, note }),
    ]);
  }, [participants]);

  // ── Puntos de equipo ───────────────────────────────────────────────────────
  const giveTeamPoints = useCallback(async (teamId, categoryId, amount, coachId, note = "") => {
    const t = teams.find(x => x.id === teamId);
    if (!t) return;
    setTeams(prev => prev.map(x => x.id === teamId ? { ...x, teamPoints: x.teamPoints + amount } : x));
    await Promise.all([
      supabase.from("teams").update({ team_points: t.teamPoints + amount }).eq("id", teamId),
      supabase.from("transactions").insert({ type: "team_points", team_id: teamId, category_id: categoryId, amount, coach_id: coachId, note }),
    ]);
  }, [teams]);

  // ── Banco ──────────────────────────────────────────────────────────────────
  const depositBank = useCallback(async (participantId, amount, coachId) => {
    const p = participants.find(x => x.id === participantId);
    if (!p) return;
    setParticipants(prev => prev.map(x => x.id === participantId ? { ...x, bankBalance: x.bankBalance + amount } : x));
    await Promise.all([
      supabase.from("participants").update({ bank_balance: p.bankBalance + amount }).eq("id", participantId),
      supabase.from("transactions").insert({ type: "bank_deposit", participant_id: participantId, amount, coach_id: coachId, note: "Depósito de billetes" }),
    ]);
  }, [participants]);

  // ── Corrección de movimiento (solo admin) ──────────────────────────────────
  const correctTransaction = useCallback(async (txId, newAmount, coachId, reason) => {
    const tx = transactions.find(x => x.id === txId);
    if (!tx) return;
    const diff = newAmount - tx.amount;
    const ops = [
      supabase.from("transactions").update({ amount: newAmount, corrected: true, correction_note: reason, corrected_by: coachId }).eq("id", txId),
    ];
    if (tx.type === "personal_points" && tx.participantId) {
      const p = participants.find(x => x.id === tx.participantId);
      if (p) {
        setParticipants(prev => prev.map(x => x.id === tx.participantId ? { ...x, personalPoints: x.personalPoints + diff } : x));
        ops.push(supabase.from("participants").update({ personal_points: p.personalPoints + diff }).eq("id", tx.participantId));
      }
    } else if (tx.type === "team_points" && tx.teamId) {
      const t = teams.find(x => x.id === tx.teamId);
      if (t) {
        setTeams(prev => prev.map(x => x.id === tx.teamId ? { ...x, teamPoints: x.teamPoints + diff } : x));
        ops.push(supabase.from("teams").update({ team_points: t.teamPoints + diff }).eq("id", tx.teamId));
      }
    }
    await Promise.all(ops);
  }, [transactions, participants, teams]);

  // ── CRUD Participantes ─────────────────────────────────────────────────────
  const addParticipant    = useCallback(async (name, teamId) => { await supabase.from("participants").insert({ name: name.trim(), team_id: parseInt(teamId), personal_points: 0, bank_balance: 0 }); }, []);
  const editParticipant   = useCallback(async (id, name, teamId) => { await supabase.from("participants").update({ name: name.trim(), team_id: parseInt(teamId) }).eq("id", id); }, []);
  const deleteParticipant = useCallback(async (id) => { await supabase.from("participants").delete().eq("id", id); }, []);

  // ── CRUD Equipos ───────────────────────────────────────────────────────────
  const addTeam    = useCallback(async (name, color, emoji) => { await supabase.from("teams").insert({ name: name.trim(), color, emoji, team_points: 0 }); }, []);
  const editTeam   = useCallback(async (id, name, color, emoji) => { await supabase.from("teams").update({ name: name.trim(), color, emoji }).eq("id", id); }, []);
  const deleteTeam = useCallback(async (id) => { await supabase.from("teams").delete().eq("id", id); }, []);

  // ── CRUD Coaches ───────────────────────────────────────────────────────────
  const addCoach    = useCallback(async (name, email, password, role) => { await supabase.from("coaches").insert({ name: name.trim(), email: email.trim(), password, role }); }, []);
  const editCoach   = useCallback(async (id, name, email, password, role) => { await supabase.from("coaches").update({ name, email, password, role }).eq("id", id); }, []);
  const deleteCoach = useCallback(async (id) => { await supabase.from("coaches").delete().eq("id", id); }, []);

  // ── CRUD Categorías ────────────────────────────────────────────────────────
  const addCategory    = useCallback(async (name, type, defaultPts, emoji) => { await supabase.from("categories").insert({ name: name.trim(), type, default_pts: parseInt(defaultPts), active: true, emoji }); }, []);
  const toggleCategory = useCallback(async (id) => { const cat = categories.find(c => c.id === id); if (!cat) return; await supabase.from("categories").update({ active: !cat.active }).eq("id", id); }, [categories]);
  const deleteCategory = useCallback(async (id) => { await supabase.from("categories").delete().eq("id", id); }, []);

  return { loading, coaches, teams, participants, categories, transactions, givePersonalPoints, giveTeamPoints, depositBank, correctTransaction, addParticipant, editParticipant, deleteParticipant, addTeam, editTeam, deleteTeam, addCoach, editCoach, deleteCoach, addCategory, toggleCategory, deleteCategory };
};

const css = `
  @import url('https://fonts.googleapis.com/css2?family=Syne:wght@400;600;700;800&family=DM+Sans:wght@300;400;500;600&display=swap');
  * { box-sizing: border-box; margin: 0; padding: 0; -webkit-tap-highlight-color: transparent; }
  :root { --bg:#0D0F14; --bg2:#13161E; --bg3:#1A1E29; --border:#252A38; --accent:#F5C842; --accent2:#FF6B35; --text:#F0F2F8; --muted:#6B7394; --success:#2ECC71; --danger:#E63946; --radius:14px; --font-head:'Syne',sans-serif; --font-body:'DM Sans',sans-serif; }
  body { background:var(--bg); color:var(--text); font-family:var(--font-body); }
  .app { min-height:100vh; max-width:480px; margin:0 auto; display:flex; flex-direction:column; }
  .login-wrap { min-height:100vh; display:flex; flex-direction:column; align-items:center; justify-content:center; padding:24px; position:relative; overflow:hidden; }
  .login-bg { position:absolute; inset:0; background:radial-gradient(ellipse at 20% 20%,#F5C84220 0%,transparent 60%),radial-gradient(ellipse at 80% 80%,#FF6B3515 0%,transparent 60%); pointer-events:none; }
  .login-logo { font-family:var(--font-head); font-size:72px; font-weight:800; letter-spacing:-2px; color:var(--accent); margin-bottom:4px; }
  .login-sub { color:var(--muted); font-size:13px; letter-spacing:3px; text-transform:uppercase; margin-bottom:48px; }
  .login-card { background:var(--bg2); border:1px solid var(--border); border-radius:20px; padding:32px; width:100%; max-width:360px; }
  .field-label { font-size:11px; font-weight:600; letter-spacing:2px; text-transform:uppercase; color:var(--muted); margin-bottom:8px; }
  .field-input { width:100%; background:var(--bg3); border:1px solid var(--border); border-radius:10px; padding:14px 16px; color:var(--text); font-family:var(--font-body); font-size:15px; outline:none; transition:border-color 0.2s; margin-bottom:16px; }
  .field-input:focus { border-color:var(--accent); }
  .btn-primary { width:100%; background:var(--accent); color:#0D0F14; border:none; border-radius:12px; padding:16px; font-family:var(--font-head); font-size:16px; font-weight:700; cursor:pointer; transition:transform 0.1s; }
  .btn-primary:active { transform:scale(0.98); }
  .login-error { background:#E6394620; border:1px solid var(--danger); border-radius:10px; padding:12px; color:var(--danger); font-size:13px; margin-bottom:16px; text-align:center; }
  .header { background:var(--bg2); border-bottom:1px solid var(--border); padding:14px 20px; display:flex; align-items:center; justify-content:space-between; position:sticky; top:0; z-index:100; }
  .header-logo { font-family:var(--font-head); font-size:22px; font-weight:800; color:var(--accent); }
  .btn-logout { background:var(--bg3); border:1px solid var(--border); border-radius:8px; padding:6px 12px; color:var(--muted); font-size:12px; cursor:pointer; font-family:var(--font-body); margin-left:8px; }
  .nav { background:var(--bg2); border-top:1px solid var(--border); display:flex; position:sticky; bottom:0; z-index:100; }
  .nav-btn { flex:1; display:flex; flex-direction:column; align-items:center; gap:3px; padding:10px 4px; border:none; background:none; color:var(--muted); font-family:var(--font-body); font-size:10px; font-weight:600; cursor:pointer; border-top:2px solid transparent; }
  .nav-btn.active { color:var(--accent); border-top-color:var(--accent); }
  .nav-btn .icon { font-size:18px; }
  .content { flex:1; padding:20px; overflow-y:auto; padding-bottom:90px; }
  .card { background:var(--bg2); border:1px solid var(--border); border-radius:var(--radius); padding:18px; margin-bottom:12px; }
  .section-title { font-family:var(--font-head); font-size:22px; font-weight:800; margin-bottom:4px; }
  .section-sub { font-size:13px; color:var(--muted); margin-bottom:20px; }
  .section-label { font-family:var(--font-head); font-size:12px; font-weight:700; color:var(--muted); letter-spacing:2px; text-transform:uppercase; margin-bottom:10px; }
  .dash-grid { display:grid; grid-template-columns:1fr 1fr; gap:12px; margin-bottom:20px; }
  .dash-tile { background:var(--bg2); border:1px solid var(--border); border-radius:var(--radius); padding:18px; }
  .dash-tile-val { font-family:var(--font-head); font-size:32px; font-weight:800; color:var(--accent); }
  .dash-tile-label { font-size:11px; color:var(--muted); text-transform:uppercase; letter-spacing:1.5px; margin-top:2px; }
  .quick-btn { display:flex; align-items:center; gap:14px; background:var(--bg2); border:1px solid var(--border); border-radius:var(--radius); padding:16px; margin-bottom:10px; cursor:pointer; text-align:left; width:100%; transition:background 0.15s; }
  .quick-btn:active { background:var(--bg3); }
  .quick-btn .qb-icon { font-size:26px; }
  .quick-btn .qb-title { font-family:var(--font-head); font-size:16px; font-weight:700; color:var(--text); }
  .quick-btn .qb-sub { font-size:12px; color:var(--muted); margin-top:1px; }
  .quick-btn.accent-border { border-color:var(--accent); }
  .quick-btn.accent2-border { border-color:var(--accent2); }
  .overlay { position:fixed; inset:0; background:rgba(0,0,0,0.75); z-index:200; display:flex; align-items:flex-end; justify-content:center; animation:fadeIn 0.15s; }
  @keyframes fadeIn { from{opacity:0} to{opacity:1} }
  .sheet { background:var(--bg2); border-radius:24px 24px 0 0; border:1px solid var(--border); border-bottom:none; padding:24px; width:100%; max-width:480px; max-height:92vh; overflow-y:auto; animation:slideUp 0.25s cubic-bezier(.17,.67,.35,1); }
  @keyframes slideUp { from{transform:translateY(60px);opacity:0} to{transform:translateY(0);opacity:1} }
  .sheet-handle { width:40px; height:4px; background:var(--border); border-radius:2px; margin:0 auto 20px; }
  .sheet-title { font-family:var(--font-head); font-size:20px; font-weight:800; margin-bottom:4px; }
  .sheet-sub { font-size:13px; color:var(--muted); margin-bottom:20px; }
  .selector-grid { display:grid; grid-template-columns:1fr 1fr; gap:8px; margin-bottom:16px; }
  .sel-btn { background:var(--bg3); border:2px solid var(--border); border-radius:12px; padding:14px 10px; text-align:center; cursor:pointer; font-family:var(--font-body); color:var(--text); transition:border-color 0.15s; }
  .sel-btn.selected { border-color:var(--accent); background:#F5C84215; }
  .sel-btn .sb-emoji { font-size:22px; display:block; margin-bottom:4px; }
  .sel-btn .sb-name { font-size:13px; font-weight:600; }
  .sel-btn .sb-pts { font-size:11px; color:var(--muted); margin-top:2px; }
  .amount-ctrl { display:flex; align-items:center; gap:16px; background:var(--bg3); border:1px solid var(--border); border-radius:14px; padding:8px; margin-bottom:16px; }
  .amt-btn { background:var(--bg2); border:1px solid var(--border); border-radius:10px; width:48px; height:48px; font-size:24px; cursor:pointer; color:var(--text); display:flex; align-items:center; justify-content:center; font-family:var(--font-body); flex-shrink:0; }
  .amt-btn:active { background:var(--border); }
  .amt-val { flex:1; text-align:center; font-family:var(--font-head); font-size:36px; font-weight:800; color:var(--accent); }
  .preset-row { display:flex; gap:8px; margin-bottom:16px; flex-wrap:wrap; }
  .preset-chip { background:var(--bg3); border:1px solid var(--border); border-radius:20px; padding:7px 14px; font-size:13px; font-weight:600; cursor:pointer; color:var(--muted); font-family:var(--font-body); }
  .preset-chip:active { border-color:var(--accent); color:var(--accent); }
  .btn-confirm { width:100%; background:var(--accent); color:#0D0F14; border:none; border-radius:12px; padding:18px; font-family:var(--font-head); font-size:17px; font-weight:800; cursor:pointer; transition:transform 0.1s; }
  .btn-confirm:active { transform:scale(0.98); }
  .btn-cancel { width:100%; background:transparent; color:var(--muted); border:1px solid var(--border); border-radius:12px; padding:14px; font-family:var(--font-head); font-size:15px; font-weight:700; cursor:pointer; margin-top:8px; }
  .btn-sm { background:var(--bg3); border:1px solid var(--border); border-radius:8px; padding:6px 10px; font-size:12px; cursor:pointer; color:var(--muted); font-family:var(--font-body); }
  .btn-sm.danger { border-color:var(--danger); color:var(--danger); }
  .btn-add { background:var(--accent); color:#0D0F14; border:none; border-radius:10px; padding:10px 16px; font-family:var(--font-head); font-weight:700; font-size:14px; cursor:pointer; }
  .toast { position:fixed; top:76px; left:50%; transform:translateX(-50%); background:var(--success); color:white; padding:12px 24px; border-radius:50px; font-weight:700; font-size:14px; z-index:999; font-family:var(--font-head); animation:toastIn 0.3s cubic-bezier(.17,.67,.35,1); white-space:nowrap; box-shadow:0 8px 24px rgba(0,0,0,0.4); }
  .toast.error { background:var(--danger); }
  @keyframes toastIn { from{opacity:0;transform:translateX(-50%) translateY(-10px)} to{opacity:1;transform:translateX(-50%) translateY(0)} }
  .rank-tabs { display:flex; background:var(--bg3); border-radius:12px; padding:4px; margin-bottom:20px; }
  .rank-tab { flex:1; padding:10px; text-align:center; border-radius:9px; font-size:13px; font-weight:700; font-family:var(--font-head); cursor:pointer; color:var(--muted); border:none; background:none; }
  .rank-tab.active { background:var(--bg2); color:var(--accent); }
  .rank-item { display:flex; align-items:center; gap:12px; background:var(--bg2); border:1px solid var(--border); border-radius:12px; padding:14px 16px; margin-bottom:8px; }
  .rank-pos { font-family:var(--font-head); font-size:18px; font-weight:800; color:var(--muted); width:28px; text-align:center; }
  .rank-pos.gold{color:#FFD700;} .rank-pos.silver{color:#C0C0C0;} .rank-pos.bronze{color:#CD7F32;}
  .rank-info { flex:1; }
  .rank-name { font-size:15px; font-weight:600; }
  .rank-detail { font-size:12px; color:var(--muted); margin-top:2px; }
  .rank-pts { font-family:var(--font-head); font-size:20px; font-weight:800; color:var(--accent); }
  .progress-bar { height:4px; background:var(--border); border-radius:2px; margin-top:6px; overflow:hidden; }
  .progress-fill { height:100%; border-radius:2px; background:var(--accent); }
  .list-item { display:flex; align-items:center; gap:12px; background:var(--bg2); border:1px solid var(--border); border-radius:12px; padding:14px 16px; margin-bottom:8px; }
  .p-avatar { width:40px; height:40px; border-radius:50%; display:flex; align-items:center; justify-content:center; font-size:15px; font-weight:800; font-family:var(--font-head); flex-shrink:0; }
  .item-actions { display:flex; gap:6px; }
  .tx-item { display:flex; gap:12px; align-items:flex-start; background:var(--bg2); border:1px solid var(--border); border-radius:12px; padding:14px; margin-bottom:8px; }
  .tx-icon { font-size:20px; flex-shrink:0; margin-top:2px; }
  .tx-info { flex:1; }
  .tx-desc { font-size:14px; font-weight:600; }
  .tx-meta { font-size:11px; color:var(--muted); margin-top:3px; }
  .tx-amt { font-family:var(--font-head); font-size:18px; font-weight:800; color:var(--success); }
  .tx-corrected { font-size:10px; color:var(--accent2); background:#FF6B3520; border-radius:4px; padding:2px 6px; display:inline-block; margin-top:3px; }
  .team-card { border-radius:var(--radius); padding:16px; margin-bottom:10px; border:1px solid transparent; }
  .divider { height:1px; background:var(--border); margin:16px 0; }
  .search-input { width:100%; background:var(--bg3); border:1px solid var(--border); border-radius:12px; padding:12px 16px; color:var(--text); font-family:var(--font-body); font-size:15px; outline:none; margin-bottom:16px; }
  .search-input:focus { border-color:var(--accent); }
  .filter-row { display:flex; gap:8px; margin-bottom:16px; overflow-x:auto; padding-bottom:4px; }
  .filter-chip { flex-shrink:0; background:var(--bg3); border:1px solid var(--border); border-radius:20px; padding:7px 14px; font-size:13px; font-weight:600; cursor:pointer; color:var(--muted); font-family:var(--font-body); white-space:nowrap; }
  .filter-chip.active { background:#F5C84220; border-color:var(--accent); color:var(--accent); }
  .empty { text-align:center; padding:48px 24px; color:var(--muted); }
  .empty-icon { font-size:48px; margin-bottom:12px; }
  .empty-text { font-size:15px; }
  .badge { display:inline-block; background:var(--bg3); border:1px solid var(--border); border-radius:20px; padding:3px 10px; font-size:11px; font-weight:600; color:var(--muted); margin-left:6px; }
  .badge.admin { background:#F5C84220; border-color:var(--accent); color:var(--accent); }
  .form-select { width:100%; background:var(--bg3); border:1px solid var(--border); border-radius:10px; padding:14px 16px; color:var(--text); font-family:var(--font-body); font-size:15px; outline:none; appearance:none; margin-bottom:16px; }
  .note-input { width:100%; background:var(--bg3); border:1px solid var(--border); border-radius:10px; padding:12px 14px; color:var(--text); font-family:var(--font-body); font-size:14px; outline:none; resize:none; margin-bottom:16px; }
  .stats-row { display:flex; gap:10px; margin-top:14px; }
  .stat-box { flex:1; background:var(--bg3); border-radius:10px; padding:12px; text-align:center; }
  .stat-val { font-family:var(--font-head); font-size:22px; font-weight:800; color:var(--accent); }
  .stat-lbl { font-size:10px; color:var(--muted); text-transform:uppercase; letter-spacing:1px; margin-top:2px; }
  .balance-display { background:var(--bg3); border-radius:14px; padding:20px; text-align:center; margin-bottom:20px; }
  .balance-label { font-size:11px; color:var(--muted); text-transform:uppercase; letter-spacing:2px; }
  .balance-val { font-family:var(--font-head); font-size:42px; font-weight:800; color:var(--accent); }
  .cat-toggle { background:var(--bg3); border:1px solid var(--border); border-radius:8px; padding:5px 10px; font-size:12px; cursor:pointer; color:var(--muted); font-family:var(--font-body); }
  .cat-toggle.on { background:#2ECC7120; border-color:var(--success); color:var(--success); }
  .spinner { width:32px; height:32px; border:3px solid var(--border); border-top-color:var(--accent); border-radius:50%; animation:spin 0.8s linear infinite; margin:0 auto 16px; }
  @keyframes spin { to{transform:rotate(360deg)} }
`;

const getInitials = name => name ? name.split(" ").map(w=>w[0]).join("").slice(0,2).toUpperCase() : "?";
const getTeamColor = (teams, teamId) => teams.find(t=>t.id===teamId)?.color || "#666";
const getTeamName  = (teams, teamId) => teams.find(t=>t.id===teamId)?.name || "Sin equipo";
const formatTime   = d => new Date(d).toLocaleString("es-MX",{dateStyle:"short",timeStyle:"short"});
const posLabel     = i => i===0?"gold":i===1?"silver":i===2?"bronze":"";
const COLORS = ["#E63946","#2A9D8F","#E9C46A","#F4A261","#6A4C93","#1982C4","#E76F51","#264653","#A8DADC","#43AA8B"];

const Toast = ({ msg, type }) => <div className={`toast ${type==="error"?"error":""}`}>{msg}</div>;

const Login = ({ coaches, onLogin }) => {
  const [email,setEmail]=useState(""); const [pass,setPass]=useState(""); const [error,setError]=useState("");
  const submit = () => {
    const coach = coaches.find(c=>c.email.toLowerCase()===email.toLowerCase()&&c.password===pass);
    if(coach) onLogin(coach); else setError("Correo o contraseña incorrectos");
  };
  return (
    <div className="login-wrap">
      <div className="login-bg"/>
      <div className="login-logo">LTC</div>
      <div className="login-sub">Summer Camp · Coaches</div>
      <div className="login-card">
        {error&&<div className="login-error">{error}</div>}
        <div className="field-label">Correo</div>
        <input className="field-input" type="email" placeholder="coach@ltc.mx" value={email} onChange={e=>{setEmail(e.target.value);setError("");}} onKeyDown={e=>e.key==="Enter"&&submit()}/>
        <div className="field-label">Contraseña</div>
        <input className="field-input" type="password" placeholder="••••••••" value={pass} onChange={e=>{setPass(e.target.value);setError("");}} onKeyDown={e=>e.key==="Enter"&&submit()}/>
        <button className="btn-primary" onClick={submit}>Entrar →</button>
      </div>
    </div>
  );
};

const GivePointsSheet = ({ type, participants, teams, categories, coach, onConfirm, onClose }) => {
  const [step,setStep]=useState(1); const [selectedId,setSelectedId]=useState(null);
  const [selectedCat,setSelectedCat]=useState(null); const [amount,setAmount]=useState(5);
  const [note,setNote]=useState(""); const [search,setSearch]=useState("");
  const cats = categories.filter(c=>c.type===type&&c.active);
  const items = type==="personal" ? participants.filter(p=>p.name.toLowerCase().includes(search.toLowerCase())) : teams;
  const selectedCatObj = cats.find(c=>c.id===selectedCat);
  const selectedObj = type==="personal" ? participants.find(p=>p.id===selectedId) : teams.find(t=>t.id===selectedId);
  const confirm = () => { onConfirm(selectedId,selectedCat,amount,note); onClose(); };
  return (
    <div className="overlay" onClick={e=>e.target===e.currentTarget&&onClose()}>
      <div className="sheet">
        <div className="sheet-handle"/>
        <div style={{display:"flex",alignItems:"center",gap:10,marginBottom:4}}>
          {step>1&&<button onClick={()=>setStep(s=>s-1)} className="btn-sm">←</button>}
          <div>
            <div className="sheet-title">{type==="personal"?"👤 Puntos Personales":"🏆 Puntos por Equipo"}</div>
            <div className="sheet-sub" style={{marginBottom:0}}>Paso {step}/3 · {step===1?(type==="personal"?"¿A quién?":"¿Qué equipo?"):step===2?"¿Por qué?":"¿Cuántos puntos?"}</div>
          </div>
        </div>
        <div className="divider"/>
        {step===1&&(
          <>
            {type==="personal"&&<input className="search-input" placeholder="🔍 Buscar..." value={search} onChange={e=>setSearch(e.target.value)} autoFocus/>}
            {items.length===0&&<div className="empty"><div className="empty-icon">{type==="personal"?"👤":"🛡️"}</div><div className="empty-text">No hay {type==="personal"?"participantes":"equipos"} registrados</div></div>}
            {items.map(item=>(
              <div key={item.id} onClick={()=>{setSelectedId(item.id);setStep(2);}}
                style={{display:"flex",alignItems:"center",gap:12,background:"var(--bg2)",border:`1px solid ${selectedId===item.id?"var(--accent)":"var(--border)"}`,borderRadius:12,padding:"14px 16px",marginBottom:8,cursor:"pointer"}}>
                {type==="personal"?(
                  <><div className="p-avatar" style={{background:getTeamColor(teams,item.teamId)+"30",color:getTeamColor(teams,item.teamId)}}>{getInitials(item.name)}</div>
                  <div style={{flex:1}}><div style={{fontWeight:600}}>{item.name}</div><div style={{fontSize:12,color:"var(--muted)"}}>{getTeamName(teams,item.teamId)} · {item.personalPoints} pts</div></div></>
                ):(
                  <><div style={{fontSize:26}}>{item.emoji}</div>
                  <div style={{flex:1}}><div style={{fontWeight:700,fontFamily:"var(--font-head)",fontSize:16}}>{item.name}</div><div style={{fontSize:12,color:"var(--muted)"}}>{item.teamPoints} pts</div></div>
                  <div style={{width:12,height:12,borderRadius:"50%",background:item.color}}/></>
                )}
              </div>
            ))}
          </>
        )}
        {step===2&&(
          <>
            <div style={{fontSize:13,color:"var(--muted)",marginBottom:14}}>Para: <strong style={{color:"var(--text)"}}>{selectedObj?.name}</strong></div>
            {cats.length===0&&<div className="empty"><div className="empty-text">No hay categorías activas</div></div>}
            <div className="selector-grid">
              {cats.map(cat=>(
                <div key={cat.id} className={`sel-btn ${selectedCat===cat.id?"selected":""}`} onClick={()=>{setSelectedCat(cat.id);setAmount(cat.defaultPts);setStep(3);}}>
                  <span className="sb-emoji">{cat.emoji}</span><div className="sb-name">{cat.name}</div><div className="sb-pts">{cat.defaultPts} pts</div>
                </div>
              ))}
            </div>
          </>
        )}
        {step===3&&(
          <>
            <div style={{fontSize:13,color:"var(--muted)",marginBottom:14}}><strong style={{color:"var(--text)"}}>{selectedObj?.name}</strong> · {selectedCatObj?.emoji} {selectedCatObj?.name}</div>
            <div className="amount-ctrl">
              <button className="amt-btn" onClick={()=>setAmount(a=>Math.max(0,a-1))}>−</button>
              <div className="amt-val">{amount}</div>
              <button className="amt-btn" onClick={()=>setAmount(a=>a+1)}>+</button>
            </div>
            <div className="preset-row">{[1,3,5,10,15,20].map(v=><button key={v} className="preset-chip" onClick={()=>setAmount(v)}>{v}</button>)}</div>
            <textarea className="note-input" rows={2} placeholder="Nota opcional..." value={note} onChange={e=>setNote(e.target.value)}/>
            <button className="btn-confirm" onClick={confirm}>✓ Dar {amount} puntos</button>
            <button className="btn-cancel" onClick={onClose}>Cancelar</button>
          </>
        )}
      </div>
    </div>
  );
};

const BankSheet = ({ participants, teams, onConfirm, onClose }) => {
  const [selectedId,setSelectedId]=useState(null); const [amount,setAmount]=useState(50);
  const [search,setSearch]=useState(""); const [step,setStep]=useState(1);
  const filtered = participants.filter(p=>p.name.toLowerCase().includes(search.toLowerCase()));
  const selected = participants.find(p=>p.id===selectedId);
  return (
    <div className="overlay" onClick={e=>e.target===e.currentTarget&&onClose()}>
      <div className="sheet">
        <div className="sheet-handle"/>
        <div className="sheet-title">🏦 Depósito al Banco</div>
        <div className="sheet-sub">{step===1?"¿Quién deposita billetes?":"¿Cuántos billetes?"}</div>
        {step===1&&(
          <>
            <input className="search-input" placeholder="🔍 Buscar..." value={search} onChange={e=>setSearch(e.target.value)} autoFocus/>
            {filtered.length===0&&<div className="empty"><div className="empty-text">Sin participantes registrados</div></div>}
            {filtered.map(p=>(
              <div key={p.id} onClick={()=>{setSelectedId(p.id);setStep(2);}}
                style={{display:"flex",alignItems:"center",gap:12,background:"var(--bg2)",border:"1px solid var(--border)",borderRadius:12,padding:"14px 16px",marginBottom:8,cursor:"pointer"}}>
                <div className="p-avatar" style={{background:getTeamColor(teams,p.teamId)+"30",color:getTeamColor(teams,p.teamId)}}>{getInitials(p.name)}</div>
                <div style={{flex:1}}><div style={{fontWeight:600}}>{p.name}</div><div style={{fontSize:12,color:"var(--muted)"}}>Banco: <strong style={{color:"var(--accent)"}}>{p.bankBalance}</strong></div></div>
              </div>
            ))}
          </>
        )}
        {step===2&&selected&&(
          <>
            <div className="balance-display">
              <div style={{fontSize:36,marginBottom:4}}>💵</div>
              <div className="balance-label">Saldo actual · {selected.name}</div>
              <div className="balance-val">{selected.bankBalance}</div>
            </div>
            <div className="amount-ctrl">
              <button className="amt-btn" onClick={()=>setAmount(a=>Math.max(0,a-10))}>−</button>
              <div className="amt-val">{amount}</div>
              <button className="amt-btn" onClick={()=>setAmount(a=>a+10)}>+</button>
            </div>
            <div className="preset-row">{[10,20,50,100,200,500].map(v=><button key={v} className="preset-chip" onClick={()=>setAmount(v)}>{v}</button>)}</div>
            <button className="btn-confirm" onClick={()=>{onConfirm(selectedId,amount);onClose();}}>🏦 Depositar {amount} billetes</button>
            <button className="btn-cancel" onClick={()=>setStep(1)}>← Cambiar participante</button>
          </>
        )}
      </div>
    </div>
  );
};

const TxItem = ({ tx, store, onEdit, compact }) => {
  const p=store.participants.find(x=>x.id===tx.participantId);
  const t=store.teams.find(x=>x.id===tx.teamId);
  const cat=store.categories.find(x=>x.id===tx.categoryId);
  const coach=store.coaches.find(x=>x.id===tx.coachId);
  const icons={personal_points:cat?.emoji||"⭐",team_points:"🏆",bank_deposit:"🏦"};
  const desc=tx.type==="bank_deposit"?`Depósito — ${p?.name}`:tx.type==="personal_points"?`${cat?.name||"Puntos"} — ${p?.name}`:`${cat?.name||"Puntos"} — ${t?.name}`;
  return (
    <div className="tx-item">
      <div className="tx-icon">{icons[tx.type]||"📝"}</div>
      <div className="tx-info">
        <div className="tx-desc">{desc}</div>
        <div className="tx-meta">{coach?.name} · {formatTime(tx.createdAt)}</div>
        {tx.note&&<div className="tx-meta" style={{fontStyle:"italic"}}>"{tx.note}"</div>}
        {tx.corrected&&<span className="tx-corrected">Corregido</span>}
      </div>
      <div>
        <div className="tx-amt">+{tx.amount}</div>
        {!compact&&onEdit&&<button onClick={()=>onEdit(tx)} className="btn-sm" style={{marginTop:6,display:"block"}}>Editar</button>}
      </div>
    </div>
  );
};

const Dashboard = ({ store, coach, onAction }) => {
  const {participants,teams,transactions}=store;
  const today=transactions.filter(tx=>new Date(tx.createdAt).toDateString()===new Date().toDateString());
  const topTeam=[...teams].sort((a,b)=>b.teamPoints-a.teamPoints)[0];
  return (
    <div className="content">
      <div className="section-title">Hola, {coach.name.split(" ").slice(-1)[0]} 👋</div>
      <div className="section-sub">Panel del campamento LTC</div>
      <div className="dash-grid">
        <div className="dash-tile"><div className="dash-tile-val">{participants.length}</div><div className="dash-tile-label">Participantes</div></div>
        <div className="dash-tile"><div className="dash-tile-val">{teams.length}</div><div className="dash-tile-label">Equipos</div></div>
        <div className="dash-tile"><div className="dash-tile-val">{today.length}</div><div className="dash-tile-label">Movs. hoy</div></div>
        <div className="dash-tile"><div className="dash-tile-val">{transactions.length}</div><div className="dash-tile-label">Total movs.</div></div>
      </div>
      {topTeam&&(
        <div className="card" style={{borderColor:topTeam.color+"60",background:topTeam.color+"10",marginBottom:16}}>
          <div style={{fontSize:11,color:"var(--muted)",marginBottom:4,textTransform:"uppercase",letterSpacing:1.5}}>🏆 Equipo líder</div>
          <div style={{display:"flex",alignItems:"center",gap:10}}>
            <span style={{fontSize:28}}>{topTeam.emoji}</span>
            <div>
              <div style={{fontFamily:"var(--font-head)",fontSize:20,fontWeight:800,color:topTeam.color}}>{topTeam.name}</div>
              <div style={{fontSize:13,color:"var(--muted)"}}>{topTeam.teamPoints} puntos</div>
            </div>
          </div>
        </div>
      )}
      <div className="section-label" style={{marginBottom:12}}>Acciones rápidas</div>
      <button className="quick-btn accent-border" onClick={()=>onAction("personal")}><span className="qb-icon">👤</span><div><div className="qb-title">Puntos Personales</div><div className="qb-sub">Asignar a un participante</div></div><span style={{color:"var(--accent)",fontSize:20}}>→</span></button>
      <button className="quick-btn accent2-border" onClick={()=>onAction("team")}><span className="qb-icon">🏆</span><div><div className="qb-title">Puntos por Equipo</div><div className="qb-sub">Asignar a un equipo completo</div></div><span style={{color:"var(--accent2)",fontSize:20}}>→</span></button>
      <button className="quick-btn" onClick={()=>onAction("bank")}><span className="qb-icon">🏦</span><div><div className="qb-title">Depósito al Banco</div><div className="qb-sub">Canjear billetes físicos</div></div><span style={{color:"var(--muted)",fontSize:20}}>→</span></button>
      {transactions.length>0&&(
        <><div className="divider"/><div className="section-label" style={{marginBottom:12}}>Últimos movimientos</div>{transactions.slice(0,3).map(tx=><TxItem key={tx.id} tx={tx} store={store} compact/>)}</>
      )}
    </div>
  );
};

const Rankings = ({ store }) => {
  const {participants,teams}=store; const [tab,setTab]=useState("teams");
  const sortedTeams=[...teams].sort((a,b)=>b.teamPoints-a.teamPoints);
  const sortedP=[...participants].sort((a,b)=>(b.personalPoints+b.bankBalance)-(a.personalPoints+a.bankBalance));
  const maxT=sortedTeams[0]?.teamPoints||1;
  const maxP=sortedP[0]?(sortedP[0].personalPoints+sortedP[0].bankBalance)||1:1;
  return (
    <div className="content">
      <div className="section-title">Rankings</div>
      <div className="section-sub">Clasificación actual</div>
      <div className="rank-tabs">
        <button className={`rank-tab ${tab==="teams"?"active":""}`} onClick={()=>setTab("teams")}>🏆 Equipos</button>
        <button className={`rank-tab ${tab==="personal"?"active":""}`} onClick={()=>setTab("personal")}>👤 Individuales</button>
      </div>
      {tab==="teams"&&(sortedTeams.length===0?<div className="empty"><div className="empty-icon">🛡️</div><div className="empty-text">Aún no hay equipos</div></div>:sortedTeams.map((team,i)=>(
        <div key={team.id} className="rank-item" style={{borderColor:i===0?team.color+"80":"var(--border)"}}>
          <div className={`rank-pos ${posLabel(i)}`}>{i+1}</div>
          <div style={{fontSize:22}}>{team.emoji}</div>
          <div className="rank-info"><div className="rank-name" style={{color:i===0?team.color:"var(--text)"}}>{team.name}</div><div className="progress-bar"><div className="progress-fill" style={{width:`${(team.teamPoints/maxT)*100}%`,background:team.color}}/></div></div>
          <div className="rank-pts" style={{color:i===0?team.color:"var(--accent)"}}>{team.teamPoints}</div>
        </div>
      )))}
      {tab==="personal"&&(sortedP.length===0?<div className="empty"><div className="empty-icon">👤</div><div className="empty-text">Aún no hay participantes</div></div>:sortedP.map((p,i)=>{
        const total=p.personalPoints+p.bankBalance; const tc=getTeamColor(teams,p.teamId);
        return (
          <div key={p.id} className="rank-item">
            <div className={`rank-pos ${posLabel(i)}`}>{i+1}</div>
            <div className="p-avatar" style={{background:tc+"30",color:tc,width:36,height:36,borderRadius:"50%",display:"flex",alignItems:"center",justifyContent:"center",fontFamily:"var(--font-head)",fontWeight:800,fontSize:13}}>{getInitials(p.name)}</div>
            <div className="rank-info"><div className="rank-name">{p.name}</div><div className="rank-detail">{getTeamName(teams,p.teamId)} · banco:{p.bankBalance}</div><div className="progress-bar"><div className="progress-fill" style={{width:`${(total/maxP)*100}%`}}/></div></div>
            <div className="rank-pts">{total}</div>
          </div>
        );
      }))}
    </div>
  );
};

const Participantes = ({ store, coach }) => {
  const {participants,teams,transactions}=store;
  const [search,setSearch]=useState(""); const [teamFilter,setTeamFilter]=useState(null);
  const [detail,setDetail]=useState(null); const [showAdd,setShowAdd]=useState(false);
  const [editP,setEditP]=useState(null); const [form,setForm]=useState({name:"",teamId:teams[0]?.id||""});
  const filtered=participants.filter(p=>p.name.toLowerCase().includes(search.toLowerCase())).filter(p=>!teamFilter||p.teamId===teamFilter).sort((a,b)=>(b.personalPoints+b.bankBalance)-(a.personalPoints+a.bankBalance));
  const openAdd=()=>{setForm({name:"",teamId:teams[0]?.id||""});setEditP(null);setShowAdd(true);};
  const openEdit=(p)=>{setForm({name:p.name,teamId:p.teamId});setEditP(p);setShowAdd(true);};
  const save=()=>{if(!form.name.trim())return;if(editP)store.editParticipant(editP.id,form.name,form.teamId);else store.addParticipant(form.name,form.teamId);setShowAdd(false);};
  const confirmDelete=(p)=>{if(window.confirm(`¿Eliminar a ${p.name}?`))store.deleteParticipant(p.id);};

  if(detail){
    const p=participants.find(x=>x.id===detail);
    if(!p){setDetail(null);return null;}
    const pTxs=transactions.filter(tx=>tx.participantId===p.id);
    const tc=getTeamColor(teams,p.teamId);
    return (
      <div className="content">
        <button onClick={()=>setDetail(null)} className="btn-sm" style={{marginBottom:16}}>← Volver</button>
        <div className="card" style={{textAlign:"center",marginBottom:16}}>
          <div className="p-avatar" style={{background:tc+"30",color:tc,width:64,height:64,borderRadius:"50%",display:"flex",alignItems:"center",justifyContent:"center",fontFamily:"var(--font-head)",fontWeight:800,fontSize:22,margin:"0 auto 8px"}}>{getInitials(p.name)}</div>
          <div style={{fontFamily:"var(--font-head)",fontSize:22,fontWeight:800}}>{p.name}</div>
          <div style={{fontSize:13,color:"var(--muted)",marginTop:4}}>{getTeamName(teams,p.teamId)}</div>
          <div className="stats-row">
            <div className="stat-box"><div className="stat-val">{p.personalPoints}</div><div className="stat-lbl">Personales</div></div>
            <div className="stat-box"><div className="stat-val" style={{color:"var(--success)"}}>{p.bankBalance}</div><div className="stat-lbl">Banco</div></div>
            <div className="stat-box"><div className="stat-val">{p.personalPoints+p.bankBalance}</div><div className="stat-lbl">Total</div></div>
          </div>
        </div>
        <div className="section-label" style={{marginBottom:10}}>Historial</div>
        {pTxs.length===0?<div className="empty"><div className="empty-icon">📭</div><div className="empty-text">Sin movimientos</div></div>:pTxs.map(tx=><TxItem key={tx.id} tx={tx} store={store} compact/>)}
      </div>
    );
  }

  return (
    <div className="content">
      <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start",marginBottom:4}}>
        <div><div className="section-title">Participantes</div><div className="section-sub">{participants.length} registrados</div></div>
        {coach.role==="admin"&&<button className="btn-add" onClick={openAdd}>+ Agregar</button>}
      </div>
      <input className="search-input" placeholder="🔍 Buscar..." value={search} onChange={e=>setSearch(e.target.value)}/>
      <div className="filter-row">
        <button className={`filter-chip ${!teamFilter?"active":""}`} onClick={()=>setTeamFilter(null)}>Todos</button>
        {teams.map(t=><button key={t.id} className={`filter-chip ${teamFilter===t.id?"active":""}`} onClick={()=>setTeamFilter(teamFilter===t.id?null:t.id)}>{t.emoji} {t.name}</button>)}
      </div>
      {filtered.length===0&&<div className="empty"><div className="empty-icon">👤</div><div className="empty-text">{participants.length===0?"Agrega participantes desde el botón de arriba":"Sin resultados"}</div></div>}
      {filtered.map(p=>{
        const tc=getTeamColor(teams,p.teamId);
        return (
          <div key={p.id} className="list-item">
            <div className="p-avatar" style={{background:tc+"30",color:tc,cursor:"pointer"}} onClick={()=>setDetail(p.id)}>{getInitials(p.name)}</div>
            <div style={{flex:1,cursor:"pointer"}} onClick={()=>setDetail(p.id)}>
              <div style={{fontWeight:600,fontSize:15}}>{p.name}</div>
              <div style={{fontSize:12,color:"var(--muted)"}}>{getTeamName(teams,p.teamId)} · {p.personalPoints+p.bankBalance} pts</div>
            </div>
            {coach.role==="admin"&&<div className="item-actions"><button className="btn-sm" onClick={()=>openEdit(p)}>✏️</button><button className="btn-sm danger" onClick={()=>confirmDelete(p)}>✕</button></div>}
          </div>
        );
      })}
      {showAdd&&(
        <div className="overlay" onClick={e=>e.target===e.currentTarget&&setShowAdd(false)}>
          <div className="sheet">
            <div className="sheet-handle"/>
            <div className="sheet-title">{editP?"Editar Participante":"Nuevo Participante"}</div>
            <div className="field-label">Nombre completo</div>
            <input className="field-input" placeholder="Nombre Apellido" value={form.name} onChange={e=>setForm(f=>({...f,name:e.target.value}))} autoFocus/>
            <div className="field-label">Equipo</div>
            {teams.length===0?<div style={{fontSize:13,color:"var(--danger)",marginBottom:16}}>Primero crea equipos en la sección Equipos</div>:
              <select className="form-select" value={form.teamId} onChange={e=>setForm(f=>({...f,teamId:parseInt(e.target.value)}))}>
                {teams.map(t=><option key={t.id} value={t.id}>{t.emoji} {t.name}</option>)}
              </select>}
            <button className="btn-confirm" onClick={save}>{editP?"Guardar cambios":"Agregar participante"}</button>
            <button className="btn-cancel" onClick={()=>setShowAdd(false)}>Cancelar</button>
          </div>
        </div>
      )}
    </div>
  );
};

const Equipos = ({ store, coach }) => {
  const {teams,participants}=store;
  const [showForm,setShowForm]=useState(false); const [editT,setEditT]=useState(null);
  const [form,setForm]=useState({name:"",color:COLORS[0],emoji:"⚡"});
  const sortedTeams=[...teams].sort((a,b)=>b.teamPoints-a.teamPoints);
  const openAdd=()=>{setForm({name:"",color:COLORS[teams.length%COLORS.length],emoji:"⚡"});setEditT(null);setShowForm(true);};
  const openEdit=(t)=>{setForm({name:t.name,color:t.color,emoji:t.emoji});setEditT(t);setShowForm(true);};
  const save=()=>{if(!form.name.trim())return;if(editT)store.editTeam(editT.id,form.name,form.color,form.emoji);else store.addTeam(form.name,form.color,form.emoji);setShowForm(false);};
  const confirmDelete=(t)=>{if(window.confirm(`¿Eliminar equipo ${t.name}?`))store.deleteTeam(t.id);};
  return (
    <div className="content">
      <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start",marginBottom:4}}>
        <div><div className="section-title">Equipos</div><div className="section-sub">{teams.length} equipos · {participants.length} participantes</div></div>
        {coach.role==="admin"&&<button className="btn-add" onClick={openAdd}>+ Equipo</button>}
      </div>
      {sortedTeams.length===0&&<div className="empty"><div className="empty-icon">🛡️</div><div className="empty-text">Crea los equipos desde el botón de arriba</div></div>}
      {sortedTeams.map((team,i)=>{
        const members=participants.filter(p=>p.teamId===team.id);
        return (
          <div key={team.id} className="team-card" style={{background:team.color+"12",borderColor:i===0?team.color+"80":team.color+"30"}}>
            <div style={{display:"flex",alignItems:"center",gap:10,marginBottom:8}}>
              <span style={{fontSize:24}}>{team.emoji}</span>
              <div style={{flex:1}}>
                <div style={{fontFamily:"var(--font-head)",fontSize:18,fontWeight:800,color:team.color}}>{team.name}</div>
                <div style={{fontSize:12,color:"var(--muted)"}}>{members.length} integrantes</div>
              </div>
              {i===0&&teams.length>1&&<span>👑</span>}
              {coach.role==="admin"&&<div className="item-actions"><button className="btn-sm" onClick={()=>openEdit(team)}>✏️</button><button className="btn-sm danger" onClick={()=>confirmDelete(team)}>✕</button></div>}
            </div>
            <div style={{fontFamily:"var(--font-head)",fontSize:28,fontWeight:800,color:team.color,marginBottom:10}}>{team.teamPoints} <span style={{fontSize:14,color:"var(--muted)",fontFamily:"var(--font-body)",fontWeight:400}}>pts</span></div>
            {members.length>0&&<div style={{display:"flex",flexWrap:"wrap",gap:6}}>{members.map(m=><div key={m.id} style={{background:team.color+"20",border:`1px solid ${team.color}40`,borderRadius:8,padding:"3px 10px",fontSize:12,color:team.color,fontWeight:600}}>{m.name.split(" ")[0]}</div>)}</div>}
          </div>
        );
      })}
      {showForm&&(
        <div className="overlay" onClick={e=>e.target===e.currentTarget&&setShowForm(false)}>
          <div className="sheet">
            <div className="sheet-handle"/>
            <div className="sheet-title">{editT?"Editar Equipo":"Nuevo Equipo"}</div>
            <div className="field-label">Nombre del equipo</div>
            <input className="field-input" placeholder="Ej: Panteras" value={form.name} onChange={e=>setForm(f=>({...f,name:e.target.value}))} autoFocus/>
            <div className="field-label">Emoji / ícono</div>
            <input className="field-input" placeholder="🦁" value={form.emoji} onChange={e=>setForm(f=>({...f,emoji:e.target.value}))}/>
            <div className="field-label">Color del equipo</div>
            <div style={{display:"flex",gap:8,flexWrap:"wrap",marginBottom:12}}>
              {COLORS.map(c=><div key={c} onClick={()=>setForm(f=>({...f,color:c}))} style={{width:36,height:36,borderRadius:"50%",background:c,cursor:"pointer",border:form.color===c?"3px solid white":"3px solid transparent",boxShadow:form.color===c?`0 0 0 2px ${c}`:"none"}}/>)}
            </div>
            <input type="color" className="field-input" style={{height:44,padding:4,cursor:"pointer",marginBottom:16}} value={form.color} onChange={e=>setForm(f=>({...f,color:e.target.value}))}/>
            <button className="btn-confirm" onClick={save}>{editT?"Guardar cambios":"Crear equipo"}</button>
            <button className="btn-cancel" onClick={()=>setShowForm(false)}>Cancelar</button>
          </div>
        </div>
      )}
    </div>
  );
};

const Historial = ({ store, coach }) => {
  const {transactions}=store; const [filter,setFilter]=useState("all");
  const [editTx,setEditTx]=useState(null); const [newAmt,setNewAmt]=useState(0); const [reason,setReason]=useState("");
  const filters=[{key:"all",label:"Todo"},{key:"personal_points",label:"Personales"},{key:"team_points",label:"Equipos"},{key:"bank_deposit",label:"Banco"}];
  const shown=filter==="all"?transactions:transactions.filter(tx=>tx.type===filter);
  return (
    <div className="content">
      <div className="section-title">Historial</div>
      <div className="section-sub">{transactions.length} movimientos</div>
      <div className="filter-row">{filters.map(f=><button key={f.key} className={`filter-chip ${filter===f.key?"active":""}`} onClick={()=>setFilter(f.key)}>{f.label}</button>)}</div>
      {shown.length===0?<div className="empty"><div className="empty-icon">📭</div><div className="empty-text">Sin movimientos aún</div></div>:shown.map(tx=><TxItem key={tx.id} tx={tx} store={store} onEdit={coach.role==="admin"?(tx)=>{setEditTx(tx);setNewAmt(tx.amount);setReason("");}:null}/>)}
      {editTx&&(
        <div className="overlay" onClick={e=>e.target===e.currentTarget&&setEditTx(null)}>
          <div className="sheet">
            <div className="sheet-handle"/>
            <div className="sheet-title">✏️ Corregir movimiento</div>
            <div className="sheet-sub">Solo admins pueden corregir puntos</div>
            <div className="field-label">Nuevo valor</div>
            <div className="amount-ctrl"><button className="amt-btn" onClick={()=>setNewAmt(a=>Math.max(0,a-1))}>−</button><div className="amt-val">{newAmt}</div><button className="amt-btn" onClick={()=>setNewAmt(a=>a+1)}>+</button></div>
            <div className="field-label">Motivo de corrección</div>
            <input className="field-input" placeholder="¿Por qué se corrige?" value={reason} onChange={e=>setReason(e.target.value)}/>
            <button className="btn-confirm" onClick={()=>{store.correctTransaction(editTx.id,parseInt(newAmt),coach.id,reason);setEditTx(null);}}>Guardar corrección</button>
            <button className="btn-cancel" onClick={()=>setEditTx(null)}>Cancelar</button>
          </div>
        </div>
      )}
    </div>
  );
};

const Admin = ({ store, coach }) => {
  const {categories,coaches}=store; const [tab,setTab]=useState("cats");
  const [showCatForm,setShowCatForm]=useState(false); const [showCoachForm,setShowCoachForm]=useState(false);
  const [editCoach,setEditCoach]=useState(null);
  const [catForm,setCatForm]=useState({name:"",type:"personal",defaultPts:"5",emoji:"⭐"});
  const [coachForm,setCoachForm]=useState({name:"",email:"",password:"ltc2025",role:"coach"});
  if(coach.role!=="admin") return <div className="content"><div className="empty"><div className="empty-icon">🔒</div><div className="empty-text">Solo admins pueden ver esta sección</div></div></div>;
  const saveCat=()=>{if(!catForm.name.trim())return;store.addCategory(catForm.name,catForm.type,catForm.defaultPts,catForm.emoji);setCatForm({name:"",type:"personal",defaultPts:"5",emoji:"⭐"});setShowCatForm(false);};
  const openAddCoach=()=>{setCoachForm({name:"",email:"",password:"ltc2025",role:"coach"});setEditCoach(null);setShowCoachForm(true);};
  const openEditCoach=(c)=>{setCoachForm({name:c.name,email:c.email,password:c.password,role:c.role});setEditCoach(c);setShowCoachForm(true);};
  const saveCoach=()=>{if(!coachForm.name.trim()||!coachForm.email.trim())return;if(editCoach)store.editCoach(editCoach.id,coachForm.name,coachForm.email,coachForm.password,coachForm.role);else store.addCoach(coachForm.name,coachForm.email,coachForm.password,coachForm.role);setShowCoachForm(false);};
  const personal=categories.filter(c=>c.type==="personal"); const team=categories.filter(c=>c.type==="team");
  return (
    <div className="content">
      <div className="section-title">Admin</div>
      <div className="section-sub">Configuración del campamento</div>
      <div className="rank-tabs" style={{marginBottom:20}}>
        <button className={`rank-tab ${tab==="cats"?"active":""}`} onClick={()=>setTab("cats")}>📋 Categorías</button>
        <button className={`rank-tab ${tab==="coaches"?"active":""}`} onClick={()=>setTab("coaches")}>👥 Coaches</button>
      </div>
      {tab==="cats"&&(
        <>
          <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:12}}>
            <div className="section-label" style={{margin:0}}>Categorías de puntos</div>
            <button className="btn-add" onClick={()=>setShowCatForm(true)}>+ Nueva</button>
          </div>
          <div className="section-label" style={{color:"var(--accent)"}}>👤 Personales</div>
          {personal.map(c=>(
            <div key={c.id} style={{display:"flex",alignItems:"center",gap:10,background:"var(--bg2)",border:"1px solid var(--border)",borderRadius:12,padding:"12px 14px",marginBottom:8}}>
              <span style={{fontSize:20}}>{c.emoji}</span>
              <div style={{flex:1}}><div style={{fontWeight:600,fontSize:14}}>{c.name}</div><div style={{fontSize:12,color:"var(--muted)"}}>{c.defaultPts} pts por defecto</div></div>
              <button className={`cat-toggle ${c.active?"on":""}`} onClick={()=>store.toggleCategory(c.id)}>{c.active?"Activa":"Inactiva"}</button>
              <button className="btn-sm danger" onClick={()=>store.deleteCategory(c.id)}>✕</button>
            </div>
          ))}
          <div className="section-label" style={{color:"var(--accent2)",marginTop:16}}>🏆 Equipos</div>
          {team.map(c=>(
            <div key={c.id} style={{display:"flex",alignItems:"center",gap:10,background:"var(--bg2)",border:"1px solid var(--border)",borderRadius:12,padding:"12px 14px",marginBottom:8}}>
              <span style={{fontSize:20}}>{c.emoji}</span>
              <div style={{flex:1}}><div style={{fontWeight:600,fontSize:14}}>{c.name}</div><div style={{fontSize:12,color:"var(--muted)"}}>{c.defaultPts} pts por defecto</div></div>
              <button className={`cat-toggle ${c.active?"on":""}`} onClick={()=>store.toggleCategory(c.id)}>{c.active?"Activa":"Inactiva"}</button>
              <button className="btn-sm danger" onClick={()=>store.deleteCategory(c.id)}>✕</button>
            </div>
          ))}
        </>
      )}
      {tab==="coaches"&&(
        <>
          <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:12}}>
            <div className="section-label" style={{margin:0}}>Coaches registrados</div>
            <button className="btn-add" onClick={openAddCoach}>+ Coach</button>
          </div>
          {coaches.map(c=>(
            <div key={c.id} className="list-item">
              <div className="p-avatar" style={{background:c.role==="admin"?"#F5C84230":"var(--bg3)",color:c.role==="admin"?"var(--accent)":"var(--muted)"}}>{getInitials(c.name)}</div>
              <div style={{flex:1}}><div style={{fontWeight:600}}>{c.name}<span className={`badge ${c.role==="admin"?"admin":""}`}>{c.role}</span></div><div style={{fontSize:12,color:"var(--muted)"}}>{c.email}</div></div>
              <div className="item-actions"><button className="btn-sm" onClick={()=>openEditCoach(c)}>✏️</button>{c.id!==coach.id&&<button className="btn-sm danger" onClick={()=>{if(window.confirm(`¿Eliminar a ${c.name}?`))store.deleteCoach(c.id);}}>✕</button>}</div>
            </div>
          ))}
        </>
      )}
      {showCatForm&&(
        <div className="overlay" onClick={e=>e.target===e.currentTarget&&setShowCatForm(false)}>
          <div className="sheet">
            <div className="sheet-handle"/>
            <div className="sheet-title">Nueva Categoría</div>
            <div className="field-label">Nombre</div>
            <input className="field-input" placeholder="Ej: Participación en misa" value={catForm.name} onChange={e=>setCatForm(f=>({...f,name:e.target.value}))} autoFocus/>
            <div className="field-label">Tipo</div>
            <select className="form-select" value={catForm.type} onChange={e=>setCatForm(f=>({...f,type:e.target.value}))}><option value="personal">Personal</option><option value="team">Equipo</option></select>
            <div className="field-label">Puntos por defecto</div>
            <input className="field-input" type="number" placeholder="5" value={catForm.defaultPts} onChange={e=>setCatForm(f=>({...f,defaultPts:e.target.value}))}/>
            <div className="field-label">Emoji</div>
            <input className="field-input" placeholder="⭐" value={catForm.emoji} onChange={e=>setCatForm(f=>({...f,emoji:e.target.value}))}/>
            <button className="btn-confirm" onClick={saveCat}>Crear categoría</button>
            <button className="btn-cancel" onClick={()=>setShowCatForm(false)}>Cancelar</button>
          </div>
        </div>
      )}
      {showCoachForm&&(
        <div className="overlay" onClick={e=>e.target===e.currentTarget&&setShowCoachForm(false)}>
          <div className="sheet">
            <div className="sheet-handle"/>
            <div className="sheet-title">{editCoach?"Editar Coach":"Nuevo Coach"}</div>
            <div className="field-label">Nombre</div>
            <input className="field-input" placeholder="Nombre del coach" value={coachForm.name} onChange={e=>setCoachForm(f=>({...f,name:e.target.value}))} autoFocus/>
            <div className="field-label">Correo</div>
            <input className="field-input" type="email" placeholder="coach@ltc.mx" value={coachForm.email} onChange={e=>setCoachForm(f=>({...f,email:e.target.value}))}/>
            <div className="field-label">Contraseña</div>
            <input className="field-input" placeholder="Contraseña" value={coachForm.password} onChange={e=>setCoachForm(f=>({...f,password:e.target.value}))}/>
            <div className="field-label">Rol</div>
            <select className="form-select" value={coachForm.role} onChange={e=>setCoachForm(f=>({...f,role:e.target.value}))}><option value="coach">Coach</option><option value="admin">Admin</option></select>
            <button className="btn-confirm" onClick={saveCoach}>{editCoach?"Guardar cambios":"Agregar coach"}</button>
            <button className="btn-cancel" onClick={()=>setShowCoachForm(false)}>Cancelar</button>
          </div>
        </div>
      )}
    </div>
  );
};

export default function LTCApp() {
  const store=useStore(); const [coach,setCoach]=useState(null);
  const [tab,setTab]=useState("dashboard"); const [sheet,setSheet]=useState(null); const [toast,setToast]=useState(null);
  const showToast=useCallback((msg,type="success")=>{setToast({msg,type});setTimeout(()=>setToast(null),2200);},[]);
  const handleGivePersonal=(participantId,categoryId,amount,note)=>{store.givePersonalPoints(participantId,categoryId,amount,coach.id,note);const p=store.participants.find(x=>x.id===participantId);const c=store.categories.find(x=>x.id===categoryId);showToast(`${c?.emoji} +${amount} a ${p?.name.split(" ")[0]}`);};
  const handleGiveTeam=(teamId,categoryId,amount,note)=>{store.giveTeamPoints(teamId,categoryId,amount,coach.id,note);const t=store.teams.find(x=>x.id===teamId);const c=store.categories.find(x=>x.id===categoryId);showToast(`${c?.emoji} +${amount} al equipo ${t?.name}`);};
  const handleDeposit=(participantId,amount)=>{store.depositBank(participantId,amount,coach.id);const p=store.participants.find(x=>x.id===participantId);showToast(`🏦 ${amount} billetes → ${p?.name.split(" ")[0]}`);};

  if(store.loading) return (
    <><style>{css}</style>
    <div className="login-wrap">
      <div className="login-bg"/>
      <div className="login-logo">LTC</div>
      <div className="spinner"/>
      <div className="login-sub" style={{marginBottom:0}}>Conectando...</div>
    </div></>
  );

  if(!coach) return(<><style>{css}</style><Login coaches={store.coaches} onLogin={setCoach}/></>);
  const navItems=[{key:"dashboard",icon:"⚡",label:"Inicio"},{key:"rankings",icon:"🏆",label:"Ranking"},{key:"participantes",icon:"👤",label:"Alumnos"},{key:"equipos",icon:"🛡️",label:"Equipos"},{key:"historial",icon:"📋",label:"Historial"},{key:"admin",icon:"⚙️",label:"Admin"}];
  return (
    <>
      <style>{css}</style>
      <div className="app">
        <div className="header">
          <div className="header-logo">LTC</div>
          <div style={{display:"flex",alignItems:"center",gap:8}}>
            <div style={{fontSize:13,fontWeight:600,color:"var(--text)"}}>{coach.name}</div>
            <button className="btn-logout" onClick={()=>setCoach(null)}>Salir</button>
          </div>
        </div>
        {tab==="dashboard"&&<Dashboard store={store} coach={coach} onAction={setSheet}/>}
        {tab==="rankings"&&<Rankings store={store}/>}
        {tab==="participantes"&&<Participantes store={store} coach={coach}/>}
        {tab==="equipos"&&<Equipos store={store} coach={coach}/>}
        {tab==="historial"&&<Historial store={store} coach={coach}/>}
        {tab==="admin"&&<Admin store={store} coach={coach}/>}
        <nav className="nav">
          {navItems.map(n=><button key={n.key} className={`nav-btn ${tab===n.key?"active":""}`} onClick={()=>setTab(n.key)}><span className="icon">{n.icon}</span>{n.label}</button>)}
        </nav>
        {sheet==="personal"&&<GivePointsSheet type="personal" participants={store.participants} teams={store.teams} categories={store.categories} coach={coach} onConfirm={handleGivePersonal} onClose={()=>setSheet(null)}/>}
        {sheet==="team"&&<GivePointsSheet type="team" participants={store.participants} teams={store.teams} categories={store.categories} coach={coach} onConfirm={handleGiveTeam} onClose={()=>setSheet(null)}/>}
        {sheet==="bank"&&<BankSheet participants={store.participants} teams={store.teams} onConfirm={handleDeposit} onClose={()=>setSheet(null)}/>}
        {toast&&<Toast msg={toast.msg} type={toast.type}/>}
      </div>
    </>
  );
}
