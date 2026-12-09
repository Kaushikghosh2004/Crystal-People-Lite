import React, { useState, useEffect, useMemo } from 'react';
import {
  Sparkles, Users, AlertTriangle, Send, LogOut,
  TrendingUp, Calendar, Award, MessageSquare, Search,
  Loader2, ShieldCheck, CheckCircle2, Clock, BarChart3,
  ArrowRight, Cpu, Database, Layers, Briefcase,
  UserCheck, FileText, Target, ChevronRight, UserPlus,
  X, Pencil, Trash2
} from 'lucide-react';
import { supabase, isSupabaseConfigured } from './lib/supabase';
import { analyzeManagerDraft, askTeamHrAssistant, summarizeEmployeeTrajectory } from './lib/ai';
import { MANAGERS, TEAM_MEMBERS } from './data/team';

const CURRENT_MONTH = '2026-12';

export default function App() {
  const [employees, setEmployees] = useState(TEAM_MEMBERS);

  const [showAddEmpModal, setShowAddEmpModal] = useState(false);
  const [newEmp, setNewEmp] = useState({ name: '', role: '', dept: 'Engineering' });

  const [currentUser, setCurrentUser] = useState(null);
  const [loginTab, setLoginTab] = useState('manager');
  const [empLoginSearch, setEmpLoginSearch] = useState('');

  const [indexLookupQuery, setIndexLookupQuery] = useState('');
  const [indexSelectedEmpId, setIndexSelectedEmpId] = useState(null);

  const [reviews, setReviews] = useState([]);
  const [loadingData, setLoadingData] = useState(true);
  const [toast, setToast] = useState('');

  const [mgrTab, setMgrTab] = useState('roster');
  const [rosterSearch, setRosterSearch] = useState('');
  const [rosterFilter, setRosterFilter] = useState('all');

  // Review Form + Edit Mode State
  const [selectedEmpId, setSelectedEmpId] = useState(TEAM_MEMBERS[0].id);
  const [reviewMonth, setReviewMonth] = useState(CURRENT_MONTH);
  const [scores, setScores] = useState({ output_quality: 4, attendance: 4, teamwork: 4 });
  const [comment, setComment] = useState('');
  const [editingReviewId, setEditingReviewId] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [aiDraftAudit, setAiDraftAudit] = useState(null);
  const [analyzingDraft, setAnalyzingDraft] = useState(false);

  const [hrQuestion, setHrQuestion] = useState('');
  const [hrAnswer, setHrAnswer] = useState('');
  const [askingHr, setAskingHr] = useState(false);

  const [trajectorySummary, setTrajectorySummary] = useState('');
  const [summarizingTrend, setSummarizingTrend] = useState(false);

  useEffect(() => {
    fetchEmployees();
    fetchReviews();
  }, []);

  async function fetchEmployees() {
    if (isSupabaseConfigured) {
      const { data, error } = await supabase
        .from('employees')
        .select('*')
        .order('created_at', { ascending: true });
      if (!error && data && data.length > 0) {
        setEmployees(data);
        setSelectedEmpId(prev =>
          data.some(emp => emp.id === prev) ? prev : data[0].id
        );
        return;
      }
    }
    setEmployees(TEAM_MEMBERS);
  }

  async function fetchReviews() {
    setLoadingData(true);
    if (isSupabaseConfigured) {
      const { data, error } = await supabase
        .from('reviews')
        .select('*')
        .order('review_month', { ascending: false })
        .order('created_at', { ascending: false });
      if (!error && data) {
        setReviews(data);
        setLoadingData(false);
        return;
      }
    }
    const cached = localStorage.getItem('crystal_reviews_fallback');
    if (cached) setReviews(JSON.parse(cached));
    setLoadingData(false);
  }

  function showNotification(msg) {
    setToast(msg);
    setTimeout(() => setToast(''), 3500);
  }

  const getInitials = (name) =>
    name.split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase();

  // Add New Employee (Supabase)
  async function handleAddEmployee(e) {
    e.preventDefault();
    if (!newEmp.name.trim() || !newEmp.role.trim()) return;

    const created = {
      id: `emp_${Date.now().toString().slice(-4)}`,
      name: newEmp.name.trim(),
      role: newEmp.role.trim(),
      dept: newEmp.dept.trim() || 'General'
    };

    if (isSupabaseConfigured) {
      const { data, error } = await supabase
        .from('employees')
        .insert([created])
        .select();
      if (error) {
        showNotification(`Supabase Error: ${error.message}`);
        return;
      }
      setEmployees(prev => [...prev, data[0]]);
    } else {
      setEmployees(prev => [...prev, created]);
    }

    setNewEmp({ name: '', role: '', dept: 'Engineering' });
    setShowAddEmpModal(false);
    showNotification(`Added ${created.name} to Supabase`);
  }

  // Delete Employee (Supabase)
  async function handleDeleteEmployee(emp) {
    const confirmed = window.confirm(
      `Remove ${emp.name} (${emp.role}) from the team directory?`
    );
    if (!confirmed) return;

    if (isSupabaseConfigured) {
      const { error } = await supabase
        .from('employees')
        .delete()
        .eq('id', emp.id);
      if (error) {
        showNotification(`Supabase Error: ${error.message}`);
        return;
      }
    }

    const updated = employees.filter(e => e.id !== emp.id);
    setEmployees(updated);

    if (selectedEmpId === emp.id && updated.length > 0) {
      setSelectedEmpId(updated[0].id);
    }
    showNotification(`Removed ${emp.name} from Supabase`);
  }

  // Start Editing a Review
  function handleStartEditReview(rev) {
    setEditingReviewId(rev.id);
    setSelectedEmpId(rev.employee_id);
    setReviewMonth(rev.review_month);
    setScores({
      output_quality: rev.output_quality,
      attendance: rev.attendance,
      teamwork: rev.teamwork
    });
    setComment(rev.comment);
    setAiDraftAudit(rev.ai_insights || null);
    showNotification(`Editing ${rev.review_month} review for ${rev.employee_name}`);
  }

  function handleCancelEditReview() {
    setEditingReviewId(null);
    setReviewMonth(CURRENT_MONTH);
    setScores({ output_quality: 4, attendance: 4, teamwork: 4 });
    setComment('');
    setAiDraftAudit(null);
  }

  // Delete a Review
  async function handleDeleteReview(rev) {
    const confirmed = window.confirm(
      `Delete ${rev.review_month} review for ${rev.employee_name}? This cannot be undone.`
    );
    if (!confirmed) return;

    if (isSupabaseConfigured) {
      const { error } = await supabase.from('reviews').delete().eq('id', rev.id);
      if (error) {
        showNotification(`Supabase Error: ${error.message}`);
        return;
      }
    }

    const updated = reviews.filter(r => r.id !== rev.id);
    setReviews(updated);
    if (!isSupabaseConfigured) {
      localStorage.setItem('crystal_reviews_fallback', JSON.stringify(updated));
    }

    if (editingReviewId === rev.id) {
      handleCancelEditReview();
    }
    showNotification(`Deleted ${rev.review_month} review for ${rev.employee_name}`);
  }

  const currentMonthReviews = useMemo(
    () => reviews.filter(r => r.review_month === CURRENT_MONTH),
    [reviews]
  );

  const reviewedThisMonthMap = useMemo(() => {
    const map = {};
    currentMonthReviews.forEach(r => {
      if (!map[r.employee_id]) map[r.employee_id] = r;
    });
    return map;
  }, [currentMonthReviews]);

  const reviewedThisMonthCount = Object.keys(reviewedThisMonthMap).length;
  const completionPct = employees.length ? Math.round((reviewedThisMonthCount / employees.length) * 100) : 0;

  const companyAvgScore = useMemo(() => {
    if (!reviews.length) return '0.0';
    const total = reviews.reduce((sum, r) => sum + (r.output_quality + r.attendance + r.teamwork) / 3, 0);
    return (total / reviews.length).toFixed(1);
  }, [reviews]);

  const coachingNeededCount = useMemo(
    () => currentMonthReviews.filter(r => r.output_quality <= 3 || r.attendance <= 3 || r.teamwork <= 3).length,
    [currentMonthReviews]
  );

  const filteredRoster = useMemo(() => {
    const q = rosterSearch.trim().toLowerCase();
    return employees.filter(emp => {
      const isReviewed = Boolean(reviewedThisMonthMap[emp.id]);
      if (rosterFilter === 'reviewed' && !isReviewed) return false;
      if (rosterFilter === 'pending' && isReviewed) return false;
      if (!q) return true;
      return (
        emp.name.toLowerCase().includes(q) ||
        emp.role.toLowerCase().includes(q) ||
        emp.dept.toLowerCase().includes(q) ||
        emp.id.toLowerCase().includes(q)
      );
    });
  }, [employees, rosterSearch, rosterFilter, reviewedThisMonthMap]);

  const selectedEmployeeHistory = useMemo(
    () => reviews.filter(r => r.employee_id === selectedEmpId),
    [reviews, selectedEmpId]
  );

  const indexLookupMatches = useMemo(() => {
    const q = indexLookupQuery.trim().toLowerCase();
    if (!q) return [];
    return employees.filter(
      e =>
        e.name.toLowerCase().includes(q) ||
        e.role.toLowerCase().includes(q) ||
        e.dept.toLowerCase().includes(q) ||
        e.id.toLowerCase().includes(q)
    );
  }, [employees, indexLookupQuery]);

  const activeLookupEmployee = useMemo(() => {
    if (!indexLookupQuery.trim()) return null;
    if (indexSelectedEmpId) {
      const found = indexLookupMatches.find(e => e.id === indexSelectedEmpId);
      if (found) return found;
    }
    return indexLookupMatches[0] || null;
  }, [indexLookupQuery, indexSelectedEmpId, indexLookupMatches]);

  const activeLookupReviews = useMemo(() => {
    if (!activeLookupEmployee) return [];
    return reviews.filter(r => r.employee_id === activeLookupEmployee.id);
  }, [activeLookupEmployee, reviews]);

  const myReviews = useMemo(() => {
    if (!currentUser || currentUser.role !== 'employee') return [];
    return reviews.filter(r => r.employee_id === currentUser.id);
  }, [reviews, currentUser]);

  const myStats = useMemo(() => {
    if (!myReviews.length) {
      return { overall: '—', output: '—', attendance: '—', teamwork: '—', strongest: 'Pending' };
    }
    const len = myReviews.length;
    const out = myReviews.reduce((s, r) => s + r.output_quality, 0) / len;
    const att = myReviews.reduce((s, r) => s + r.attendance, 0) / len;
    const team = myReviews.reduce((s, r) => s + r.teamwork, 0) / len;
    const dims = [
      { name: 'Output Quality', val: out },
      { name: 'Attendance', val: att },
      { name: 'Teamwork', val: team }
    ].sort((a, b) => b.val - a.val);
    return {
      overall: ((out + att + team) / 3).toFixed(1),
      output: out.toFixed(1),
      attendance: att.toFixed(1),
      teamwork: team.toFixed(1),
      strongest: dims[0].name
    };
  }, [myReviews]);

  const chartReviews = useMemo(
    () => [...myReviews].sort((a, b) => a.review_month.localeCompare(b.review_month)).slice(-6),
    [myReviews]
  );

  function openReviewForEmployee(empId) {
    setSelectedEmpId(empId);
    setEditingReviewId(null);
    setReviewMonth(CURRENT_MONTH);
    setScores({ output_quality: 4, attendance: 4, teamwork: 4 });
    setAiDraftAudit(null);
    setComment('');
    setMgrTab('review');
  }

  async function handleRunAiCoPilot() {
    if (!comment.trim()) {
      showNotification('Write a brief draft comment first so AI can audit & refine it.');
      return;
    }
    const emp = employees.find(e => e.id === selectedEmpId);
    if (!emp) return;
    setAnalyzingDraft(true);
    setAiDraftAudit(null);
    try {
      const result = await analyzeManagerDraft({
        employeeName: emp.name,
        role: emp.role,
        scores,
        comment
      });
      setAiDraftAudit(result);
    } catch (err) {
      showNotification(err.message);
    } finally {
      setAnalyzingDraft(false);
    }
  }

  async function handleSubmitReview(e) {
    e.preventDefault();
    if (!comment.trim()) return;
    const emp = employees.find(item => item.id === selectedEmpId);
    if (!emp) return;
    setSubmitting(true);

    const payload = {
      employee_id: emp.id,
      employee_name: emp.name,
      employee_role: emp.role,
      review_month: reviewMonth,
      output_quality: Number(scores.output_quality),
      attendance: Number(scores.attendance),
      teamwork: Number(scores.teamwork),
      comment: comment.trim(),
      ai_insights: aiDraftAudit || null
    };

    // UPDATE EXISTING REVIEW
    if (editingReviewId) {
      if (isSupabaseConfigured) {
        const { data, error } = await supabase
          .from('reviews')
          .update(payload)
          .eq('id', editingReviewId)
          .select();
        if (error) {
          showNotification(`Supabase Error: ${error.message}`);
          setSubmitting(false);
          return;
        }
        setReviews(prev => prev.map(r => (r.id === editingReviewId ? data[0] : r)));
      } else {
        const updated = reviews.map(r =>
          r.id === editingReviewId ? { ...r, ...payload } : r
        );
        setReviews(updated);
        localStorage.setItem('crystal_reviews_fallback', JSON.stringify(updated));
      }

      handleCancelEditReview();
      setSubmitting(false);
      showNotification(`Updated review for ${emp.name}`);
      return;
    }

    // CREATE NEW REVIEW
    const insertPayload = { ...payload, created_at: new Date().toISOString() };
    if (isSupabaseConfigured) {
      const { data, error } = await supabase.from('reviews').insert([insertPayload]).select();
      if (error) {
        showNotification(`Supabase Error: ${error.message}`);
        setSubmitting(false);
        return;
      }
      setReviews(prev => [data[0], ...prev]);
    } else {
      const updated = [{ id: crypto.randomUUID(), ...insertPayload }, ...reviews];
      setReviews(updated);
      localStorage.setItem('crystal_reviews_fallback', JSON.stringify(updated));
    }

    setComment('');
    setAiDraftAudit(null);
    setSubmitting(false);
    showNotification(`Monthly check-in saved for ${emp.name}`);
  }

  async function handleAskHr(e) {
    e.preventDefault();
    if (!hrQuestion.trim()) return;
    setAskingHr(true);
    try {
      const reply = await askTeamHrAssistant(hrQuestion, employees, currentMonthReviews, CURRENT_MONTH);
      setHrAnswer(reply);
    } catch (err) {
      showNotification(err.message);
    } finally {
      setAskingHr(false);
    }
  }

  async function handleSummarizeMyTrend() {
    if (!myReviews.length) return;
    setSummarizingTrend(true);
    try {
      const summary = await summarizeEmployeeTrajectory(currentUser.name, myReviews);
      setTrajectorySummary(summary);
    } catch (err) {
      showNotification(err.message);
    } finally {
      setSummarizingTrend(false);
    }
  }

  const filteredLoginEmployees = useMemo(() => {
    const q = empLoginSearch.trim().toLowerCase();
    if (!q) return employees;
    return employees.filter(
      e =>
        e.name.toLowerCase().includes(q) ||
        e.role.toLowerCase().includes(q) ||
        e.dept.toLowerCase().includes(q)
    );
  }, [employees, empLoginSearch]);

  // INDEX / LOGIN SCREEN
  if (!currentUser) {
    const lookupAvg = activeLookupReviews.length
      ? (
          activeLookupReviews.reduce(
            (sum, r) => sum + (r.output_quality + r.attendance + r.teamwork) / 3,
            0
          ) / activeLookupReviews.length
        ).toFixed(1)
      : '—';
    const lastReview = activeLookupReviews[0] || null;
    const isReviewedThisMonth = activeLookupEmployee
      ? Boolean(reviewedThisMonthMap[activeLookupEmployee.id])
      : false;

    return (
      <div className="min-h-screen w-full bg-[#050811] text-slate-100 relative overflow-hidden flex flex-col justify-between">
        <div
          className="pointer-events-none fixed inset-0 opacity-20"
          style={{
            backgroundImage:
              'linear-gradient(to right, rgba(99,102,241,0.12) 1px, transparent 1px), linear-gradient(to bottom, rgba(99,102,241,0.12) 1px, transparent 1px)',
            backgroundSize: '48px 48px'
          }}
        />
        <div className="pointer-events-none fixed -top-40 -left-40 w-[520px] h-[520px] rounded-full bg-indigo-600/20 blur-[120px]" />
        <div className="pointer-events-none fixed -bottom-40 -right-40 w-[520px] h-[520px] rounded-full bg-cyan-500/15 blur-[120px]" />

        <div className="relative z-10 flex-1 flex flex-col items-center justify-center p-6 lg:p-10 space-y-8">
          {/* INSTANT EMPLOYEE LOOKUP */}
          <div className="w-full max-w-6xl bg-slate-900/70 backdrop-blur-2xl border border-white/10 rounded-3xl p-5 sm:p-6 shadow-2xl">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div>
                <div className="flex items-center gap-2 text-xs font-semibold text-cyan-300 uppercase tracking-wider mb-1">
                  <Search className="w-3.5 h-3.5" /> Instant Employee Lookup
                </div>
                <p className="text-xs text-slate-400">
                  Type any employee name to view their profile, last review date, scores, and feedback history
                </p>
              </div>
              <div className="relative w-full md:w-96">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                <input
                  type="text"
                  value={indexLookupQuery}
                  onChange={e => {
                    setIndexLookupQuery(e.target.value);
                    setIndexSelectedEmpId(null);
                  }}
                  placeholder="Type employee name (e.g., Aarav, Priya)..."
                  className="w-full bg-slate-950/90 border border-cyan-400/30 rounded-2xl pl-10 pr-9 py-2.5 text-sm text-white focus:outline-none focus:border-cyan-400"
                />
                {indexLookupQuery && (
                  <button
                    onClick={() => {
                      setIndexLookupQuery('');
                      setIndexSelectedEmpId(null);
                    }}
                    className="absolute right-3 top-2.5 text-slate-400 hover:text-white"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>

            {indexLookupQuery.trim() && (
              <div className="mt-5 pt-5 border-t border-white/10">
                {indexLookupMatches.length === 0 ? (
                  <div className="text-center py-6 text-xs text-slate-400">
                    No employee found matching "<span className="text-white">{indexLookupQuery}</span>".
                  </div>
                ) : (
                  <div className="space-y-4">
                    {indexLookupMatches.length > 1 && (
                      <div className="flex flex-wrap gap-2">
                        {indexLookupMatches.slice(0, 8).map(emp => (
                          <button
                            key={emp.id}
                            onClick={() => setIndexSelectedEmpId(emp.id)}
                            className={`text-xs px-3 py-1.5 rounded-full border transition ${
                              activeLookupEmployee?.id === emp.id
                                ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200 font-semibold'
                                : 'bg-white/5 border-white/10 text-slate-300 hover:bg-white/10'
                            }`}
                          >
                            {emp.name} · {emp.dept}
                          </button>
                        ))}
                      </div>
                    )}

                    {activeLookupEmployee && (
                      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 bg-slate-950/80 border border-white/10 rounded-2xl p-5">
                        <div className="lg:col-span-5 space-y-4">
                          <div className="flex items-start justify-between gap-3">
                            <div className="flex items-center gap-3.5">
                              <div className="h-12 w-12 rounded-2xl bg-gradient-to-br from-indigo-500/25 to-cyan-500/25 border border-cyan-400/30 text-cyan-200 flex items-center justify-center font-bold text-sm">
                                {getInitials(activeLookupEmployee.name)}
                              </div>
                              <div>
                                <div className="text-base font-bold text-white">{activeLookupEmployee.name}</div>
                                <div className="text-xs text-slate-400">
                                  {activeLookupEmployee.role} · {activeLookupEmployee.dept}
                                </div>
                                <div className="text-[11px] text-slate-500 mt-0.5">ID: {activeLookupEmployee.id}</div>
                              </div>
                            </div>
                            <span className={`text-[11px] px-2.5 py-1 rounded-full font-semibold border ${
                              isReviewedThisMonth
                                ? 'bg-emerald-500/15 text-emerald-300 border-emerald-400/30'
                                : 'bg-amber-500/15 text-amber-300 border-amber-400/30'
                            }`}>
                              {isReviewedThisMonth ? `Reviewed (${CURRENT_MONTH})` : `Pending (${CURRENT_MONTH})`}
                            </span>
                          </div>

                          <div className="grid grid-cols-3 gap-2.5">
                            <div className="bg-white/[0.03] border border-white/[0.08] rounded-xl p-3">
                              <div className="text-[10px] text-slate-400 uppercase">Avg Score</div>
                              <div className="text-base font-bold text-cyan-300 mt-0.5">
                                {lookupAvg === '—' ? '—' : `${lookupAvg}/5`}
                              </div>
                            </div>
                            <div className="bg-white/[0.03] border border-white/[0.08] rounded-xl p-3">
                              <div className="text-[10px] text-slate-400 uppercase">Reviews</div>
                              <div className="text-base font-bold text-white mt-0.5">{activeLookupReviews.length}</div>
                            </div>
                            <div className="bg-white/[0.03] border border-white/[0.08] rounded-xl p-3">
                              <div className="text-[10px] text-slate-400 uppercase">Last Cycle</div>
                              <div className="text-xs font-bold text-emerald-300 mt-1">
                                {lastReview ? lastReview.review_month : 'None'}
                              </div>
                            </div>
                          </div>

                          <div className="bg-white/[0.02] border border-white/[0.08] rounded-xl p-3 text-xs text-slate-300 flex items-center justify-between">
                            <span className="flex items-center gap-1.5 text-slate-400">
                              <Clock className="w-3.5 h-3.5 text-cyan-400" /> Last Review Received:
                            </span>
                            <span className="font-semibold text-white">
                              {lastReview
                                ? new Date(lastReview.created_at).toLocaleDateString('en-IN', {
                                    day: 'numeric',
                                    month: 'short',
                                    year: 'numeric'
                                  })
                                : 'No review logged yet'}
                            </span>
                          </div>

                          <button
                            onClick={() => {
                              setCurrentUser({
                                ...activeLookupEmployee,
                                role: 'employee',
                                title: activeLookupEmployee.role
                              });
                              setTrajectorySummary('');
                            }}
                            className="w-full bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white text-xs font-semibold py-2.5 rounded-xl flex items-center justify-center gap-2 transition"
                          >
                            Open {activeLookupEmployee.name.split(' ')[0]}’s Full Portal
                            <ArrowRight className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        <div className="lg:col-span-7">
                          <div className="text-xs font-semibold text-slate-300 mb-2.5 flex items-center justify-between">
                            <span>Review History ({activeLookupReviews.length})</span>
                            {lastReview && <span className="text-[11px] text-slate-500">Newest first</span>}
                          </div>
                          {activeLookupReviews.length === 0 ? (
                            <div className="h-44 flex items-center justify-center rounded-2xl bg-white/[0.02] border border-white/[0.06] text-xs text-slate-400">
                              No monthly reviews recorded for {activeLookupEmployee.name} yet.
                            </div>
                          ) : (
                            <div className="space-y-2.5 max-h-56 overflow-y-auto pr-1">
                              {activeLookupReviews.map(rev => {
                                const avg = ((rev.output_quality + rev.attendance + rev.teamwork) / 3).toFixed(1);
                                return (
                                  <div key={rev.id} className="p-3.5 rounded-xl bg-white/[0.03] border border-white/[0.08]">
                                    <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                                      <div className="flex items-center gap-2">
                                        <span className="text-xs font-bold text-white">{rev.review_month}</span>
                                        <span className="text-[11px] text-slate-500">
                                          · {new Date(rev.created_at).toLocaleDateString()}
                                        </span>
                                      </div>
                                      <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-cyan-500/15 text-cyan-300">
                                        Avg {avg}/5
                                      </span>
                                    </div>
                                    <div className="flex gap-3 text-[11px] text-slate-400 mb-1.5">
                                      <span>Output: <strong className="text-slate-200">{rev.output_quality}</strong></span>
                                      <span>Attendance: <strong className="text-slate-200">{rev.attendance}</strong></span>
                                      <span>Teamwork: <strong className="text-slate-200">{rev.teamwork}</strong></span>
                                    </div>
                                    <p className="text-xs text-slate-300 leading-relaxed">{rev.comment}</p>
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* SPLIT PORTAL LOGIN */}
          <div className="w-full max-w-6xl grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
            <div className="lg:col-span-5 space-y-6">
              <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-indigo-500/10 border border-indigo-400/20 text-indigo-300 text-xs font-medium">
                <span className="h-2 w-2 rounded-full bg-cyan-400 animate-pulse" />
                Crystal Group · Monthly Check-In OS
              </div>
              <div className="space-y-3">
                <h1 className="text-4xl sm:text-5xl font-extrabold tracking-tight leading-tight">
                  Crystal People{' '}
                  <span className="bg-gradient-to-r from-indigo-400 via-cyan-300 to-emerald-300 bg-clip-text text-transparent">
                    Lite
                  </span>
                </h1>
                <p className="text-slate-400 text-sm sm:text-base leading-relaxed">
                  Structured monthly performance reviews—separating Manager evaluation tools from Employee growth timelines, powered by Supabase and Groq AI.
                </p>
              </div>
              <div className="grid grid-cols-3 gap-3 pt-1">
                <div className="bg-white/[0.03] backdrop-blur-md border border-white/10 rounded-2xl p-3.5">
                  <div className="text-xl font-bold text-white">{MANAGERS.length}</div>
                  <div className="text-[11px] text-slate-400 mt-0.5">Managers</div>
                </div>
                <div className="bg-white/[0.03] backdrop-blur-md border border-white/10 rounded-2xl p-3.5">
                  <div className="text-xl font-bold text-cyan-300">{employees.length}</div>
                  <div className="text-[11px] text-slate-400 mt-0.5">Employees</div>
                </div>
                <div className="bg-white/[0.03] backdrop-blur-md border border-white/10 rounded-2xl p-3.5">
                  <div className="text-xl font-bold text-emerald-300">{reviews.length}</div>
                  <div className="text-[11px] text-slate-400 mt-0.5">Live Reviews</div>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2.5 text-xs text-slate-400">
                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900/80 border border-white/10">
                  <Database className="w-3.5 h-3.5 text-emerald-400" />
                  {isSupabaseConfigured ? 'Supabase Connected' : 'Local Fallback'}
                </span>
                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900/80 border border-white/10">
                  <Cpu className="w-3.5 h-3.5 text-cyan-400" />
                  AI Feedback Co-Pilot
                </span>
              </div>
            </div>

            <div className="lg:col-span-7">
              <div className="bg-slate-900/65 backdrop-blur-2xl border border-white/10 rounded-3xl p-6 sm:p-8 shadow-[0_0_60px_rgba(79,70,229,0.14)]">
                <div className="grid grid-cols-2 gap-2 p-1.5 rounded-2xl bg-slate-950/90 border border-white/10 mb-6">
                  <button
                    type="button"
                    onClick={() => setLoginTab('manager')}
                    className={`flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl text-xs sm:text-sm font-semibold transition-all ${
                      loginTab === 'manager'
                        ? 'bg-gradient-to-r from-indigo-600 to-cyan-600 text-white shadow-lg shadow-indigo-600/25'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <Briefcase className="w-4 h-4" /> Manager Portal ({MANAGERS.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setLoginTab('employee')}
                    className={`flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl text-xs sm:text-sm font-semibold transition-all ${
                      loginTab === 'employee'
                        ? 'bg-gradient-to-r from-emerald-600 to-teal-600 text-white shadow-lg shadow-emerald-600/25'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <UserCheck className="w-4 h-4" /> Employee Portal ({employees.length})
                  </button>
                </div>

                {loginTab === 'manager' ? (
                  <div className="space-y-3">
                    <p className="text-xs text-slate-400">
                      Select your manager profile to score team members, add/remove employees & query AI insights
                    </p>
                    <div className="space-y-2.5">
                      {MANAGERS.map(mgr => (
                        <button
                          key={mgr.id}
                          onClick={() => {
                            setCurrentUser(mgr);
                            setMgrTab('roster');
                            setHrAnswer('');
                          }}
                          className="w-full flex items-center justify-between p-4 rounded-2xl bg-white/[0.03] hover:bg-white/[0.08] border border-white/[0.08] hover:border-indigo-400/50 transition-all text-left group"
                        >
                          <div className="flex items-center gap-3.5">
                            <div className="h-11 w-11 rounded-xl bg-indigo-500/15 border border-indigo-400/30 text-indigo-300 flex items-center justify-center text-xs font-bold">
                              {getInitials(mgr.name)}
                            </div>
                            <div>
                              <div className="text-sm font-semibold text-white group-hover:text-cyan-200 transition">
                                {mgr.name}
                              </div>
                              <div className="text-xs text-slate-400">
                                {mgr.title} · <span className="text-indigo-300/80">{mgr.dept}</span>
                              </div>
                            </div>
                          </div>
                          <ArrowRight className="w-4 h-4 text-slate-500 group-hover:text-cyan-300 group-hover:translate-x-0.5 transition" />
                        </button>
                      ))}
                    </div>
                  </div>
                ) : (
                  <div className="space-y-4">
                    <div className="relative">
                      <Search className="w-4 h-4 text-slate-500 absolute left-3.5 top-3" />
                      <input
                        type="text"
                        value={empLoginSearch}
                        onChange={e => setEmpLoginSearch(e.target.value)}
                        placeholder={`Search any of the ${employees.length} employees...`}
                        className="w-full bg-slate-950/90 border border-white/10 rounded-xl pl-10 pr-4 py-2.5 text-xs sm:text-sm text-slate-100 focus:outline-none focus:border-emerald-400/60"
                      />
                    </div>
                    <div className="space-y-2 max-h-[300px] overflow-y-auto pr-1">
                      {filteredLoginEmployees.map(emp => {
                        const reviewCount = reviews.filter(r => r.employee_id === emp.id).length;
                        return (
                          <button
                            key={emp.id}
                            onClick={() => {
                              setCurrentUser({ ...emp, role: 'employee', title: emp.role });
                              setTrajectorySummary('');
                            }}
                            className="w-full flex items-center justify-between p-3.5 rounded-2xl bg-white/[0.03] hover:bg-white/[0.08] border border-white/[0.08] hover:border-emerald-400/50 transition-all text-left group"
                          >
                            <div className="flex items-center gap-3">
                              <div className="h-10 w-10 rounded-xl bg-emerald-500/15 border border-emerald-400/30 text-emerald-300 flex items-center justify-center text-xs font-bold">
                                {getInitials(emp.name)}
                              </div>
                              <div>
                                <div className="text-sm font-semibold text-white group-hover:text-emerald-200 transition">
                                  {emp.name}
                                </div>
                                <div className="text-xs text-slate-400">{emp.role} · {emp.dept}</div>
                              </div>
                            </div>
                            <div className="flex items-center gap-2.5">
                              {reviewCount > 0 && (
                                <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 font-medium">
                                  {reviewCount} {reviewCount === 1 ? 'review' : 'reviews'}
                                </span>
                              )}
                              <ArrowRight className="w-4 h-4 text-slate-500 group-hover:text-emerald-300 group-hover:translate-x-0.5 transition" />
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        <footer className="relative z-10 py-4 text-center text-[11px] text-slate-500 border-t border-white/5">
          Crystal People Lite · Designed by Kaushik Ghosh
        </footer>
      </div>
    );
  }

  // ================= AUTHENTICATED WORKSPACE =================
  return (
    <div className="min-h-screen w-full bg-[#050811] text-slate-100 relative flex flex-col">
      <div className="pointer-events-none fixed -top-40 right-0 w-[480px] h-[480px] rounded-full bg-indigo-600/15 blur-[120px]" />
      <div className="pointer-events-none fixed bottom-0 left-0 w-[400px] h-[400px] rounded-full bg-cyan-500/10 blur-[120px]" />

      <header className="sticky top-0 z-30 border-b border-white/10 bg-[#050811]/85 backdrop-blur-xl">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className={`h-9 w-9 rounded-xl flex items-center justify-center font-bold text-sm shadow-lg ${
              currentUser.role === 'manager'
                ? 'bg-gradient-to-br from-indigo-500 to-cyan-500 shadow-indigo-500/25'
                : 'bg-gradient-to-br from-emerald-500 to-teal-500 shadow-emerald-500/25'
            }`}>
              CP
            </div>
            <div className="flex items-center gap-2.5">
              <span className="font-bold tracking-tight text-white">Crystal People</span>
              <span className={`text-[11px] px-2.5 py-0.5 rounded-full font-semibold uppercase tracking-wide border ${
                currentUser.role === 'manager'
                  ? 'bg-indigo-500/15 text-indigo-300 border-indigo-400/30'
                  : 'bg-emerald-500/15 text-emerald-300 border-emerald-400/30'
              }`}>
                {currentUser.role} Portal
              </span>
            </div>
          </div>

          <div className="flex items-center gap-4">
            <div className="text-right hidden sm:block">
              <div className="text-sm font-semibold text-white">{currentUser.name}</div>
              <div className="text-[11px] text-slate-400">{currentUser.title}</div>
            </div>
            <button
              onClick={() => setCurrentUser(null)}
              className="flex items-center gap-1.5 text-xs font-medium bg-white/5 hover:bg-white/10 text-slate-200 px-3.5 py-2 rounded-xl border border-white/10 transition"
            >
              <LogOut className="w-3.5 h-3.5 text-cyan-400" /> Switch Account
            </button>
          </div>
        </div>
      </header>

      {toast && (
        <div className="fixed bottom-5 right-5 z-50 bg-slate-900/95 backdrop-blur-xl border border-cyan-400/40 text-cyan-100 px-4 py-3 rounded-2xl shadow-2xl text-xs font-medium flex items-center gap-2.5">
          <Sparkles className="w-4 h-4 text-cyan-400 shrink-0" /> {toast}
        </div>
      )}

      {/* ADD EMPLOYEE MODAL */}
      {showAddEmpModal && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-slate-900 border border-white/15 rounded-3xl p-6 shadow-2xl">
            <div className="flex items-center justify-between mb-5">
              <div className="flex items-center gap-2.5">
                <div className="h-9 w-9 rounded-xl bg-cyan-500/15 border border-cyan-400/30 flex items-center justify-center">
                  <UserPlus className="w-4 h-4 text-cyan-300" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-white">Add New Employee</h3>
                  <p className="text-[11px] text-slate-400">Saves to Supabase & enables monthly check-ins</p>
                </div>
              </div>
              <button onClick={() => setShowAddEmpModal(false)} className="text-slate-400 hover:text-white p-1">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleAddEmployee} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-400 mb-1.5">Full Name</label>
                <input
                  type="text"
                  required
                  value={newEmp.name}
                  onChange={e => setNewEmp(s => ({ ...s, name: e.target.value }))}
                  placeholder="e.g., Riya Sengupta"
                  className="w-full bg-slate-950 border border-white/10 rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-cyan-400"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-400 mb-1.5">Job Role / Title</label>
                <input
                  type="text"
                  required
                  value={newEmp.role}
                  onChange={e => setNewEmp(s => ({ ...s, role: e.target.value }))}
                  placeholder="e.g., Full-Stack Developer"
                  className="w-full bg-slate-950 border border-white/10 rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-cyan-400"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-400 mb-1.5">Department</label>
                <select
                  value={newEmp.dept}
                  onChange={e => setNewEmp(s => ({ ...s, dept: e.target.value }))}
                  className="w-full bg-slate-950 border border-white/10 rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-cyan-400"
                >
                  {['Engineering', 'Design', 'Product', 'Infrastructure', 'Analytics', 'Operations', 'People', 'Growth'].map(d => (
                    <option key={d} value={d}>{d}</option>
                  ))}
                </select>
              </div>
              <div className="flex gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddEmpModal(false)}
                  className="flex-1 bg-white/5 hover:bg-white/10 border border-white/10 text-slate-300 py-2.5 rounded-xl text-xs font-semibold transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 bg-gradient-to-r from-indigo-600 to-cyan-600 hover:from-indigo-500 hover:to-cyan-500 text-white py-2.5 rounded-xl text-xs font-semibold transition"
                >
                  Add Employee
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <main className="relative z-10 flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-7">
        {/* MANAGER WORKSPACE */}
        {currentUser.role === 'manager' && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4 bg-slate-900/60 backdrop-blur-xl border border-white/10 rounded-2xl p-2">
              <div className="flex flex-wrap gap-1.5">
                {[
                  { id: 'roster', label: 'Team Roster & Status', icon: Users },
                  { id: 'review', label: 'Review Studio', icon: FileText },
                  { id: 'ai', label: 'Crystal AI Insights', icon: Sparkles }
                ].map(tab => (
                  <button
                    key={tab.id}
                    onClick={() => setMgrTab(tab.id)}
                    className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition ${
                      mgrTab === tab.id
                        ? 'bg-gradient-to-r from-indigo-600 to-cyan-600 text-white shadow-md shadow-indigo-600/20'
                        : 'text-slate-400 hover:text-white hover:bg-white/5'
                    }`}
                  >
                    <tab.icon className="w-4 h-4" /> {tab.label}
                  </button>
                ))}
              </div>
              <button
                onClick={() => setShowAddEmpModal(true)}
                className="inline-flex items-center gap-1.5 bg-emerald-600/20 hover:bg-emerald-600 text-emerald-200 hover:text-white border border-emerald-400/30 px-3.5 py-2 rounded-xl text-xs font-semibold transition"
              >
                <UserPlus className="w-3.5 h-3.5" /> Add Employee
              </button>
            </div>

            {mgrTab === 'roster' && (
              <div className="space-y-6">
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                  <div className="bg-slate-900/60 backdrop-blur-xl border border-white/10 rounded-2xl p-5">
                    <div className="flex items-center justify-between text-xs text-slate-400 mb-2">
                      <span>Cycle Completion</span>
                      <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                    </div>
                    <div className="text-2xl font-bold text-white">
                      {reviewedThisMonthCount}{' '}
                      <span className="text-sm font-normal text-slate-400">/ {employees.length}</span>
                    </div>
                    <div className="mt-3 h-1.5 w-full bg-slate-800 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-gradient-to-r from-emerald-500 to-cyan-400 rounded-full transition-all duration-500"
                        style={{ width: `${completionPct}%` }}
                      />
                    </div>
                  </div>
                  <div className="bg-slate-900/60 backdrop-blur-xl border border-white/10 rounded-2xl p-5">
                    <div className="flex items-center justify-between text-xs text-slate-400 mb-2">
                      <span>Pending Check-Ins</span>
                      <Clock className="w-4 h-4 text-amber-400" />
                    </div>
                    <div className="text-2xl font-bold text-amber-300">{employees.length - reviewedThisMonthCount}</div>
                    <div className="text-[11px] text-slate-500 mt-1">Remaining for {CURRENT_MONTH}</div>
                  </div>
                  <div className="bg-slate-900/60 backdrop-blur-xl border border-white/10 rounded-2xl p-5">
                    <div className="flex items-center justify-between text-xs text-slate-400 mb-2">
                      <span>Team Avg Score</span>
                      <BarChart3 className="w-4 h-4 text-cyan-400" />
                    </div>
                    <div className="text-2xl font-bold text-cyan-300">{companyAvgScore} / 5</div>
                    <div className="text-[11px] text-slate-500 mt-1">Across {reviews.length} total logs</div>
                  </div>
                  <div className="bg-slate-900/60 backdrop-blur-xl border border-white/10 rounded-2xl p-5">
                    <div className="flex items-center justify-between text-xs text-slate-400 mb-2">
                      <span>Coaching Watchlist</span>
                      <Target className="w-4 h-4 text-rose-400" />
                    </div>
                    <div className="text-2xl font-bold text-rose-300">{coachingNeededCount}</div>
                    <div className="text-[11px] text-slate-500 mt-1">Any score &le; 3 this month</div>
                  </div>
                </div>

                <div className="bg-slate-900/60 backdrop-blur-xl border border-white/10 rounded-3xl p-6">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
                    <div>
                      <h2 className="text-base font-bold text-white">Team Directory ({employees.length})</h2>
                      <p className="text-xs text-slate-400">Review team members or remove inactive profiles</p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <div className="flex bg-slate-950/90 border border-white/10 rounded-xl p-1 text-xs">
                        {['all', 'pending', 'reviewed'].map(f => (
                          <button
                            key={f}
                            onClick={() => setRosterFilter(f)}
                            className={`px-3 py-1 rounded-lg capitalize font-medium transition ${
                              rosterFilter === f ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-slate-200'
                            }`}
                          >
                            {f}
                          </button>
                        ))}
                      </div>
                      <div className="relative">
                        <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-2.5" />
                        <input
                          type="text"
                          value={rosterSearch}
                          onChange={e => setRosterSearch(e.target.value)}
                          placeholder="Filter team..."
                          className="bg-slate-950/90 border border-white/10 rounded-xl pl-8 pr-3 py-1.5 text-xs focus:outline-none focus:border-cyan-400/60"
                        />
                      </div>
                    </div>
                  </div>

                  {loadingData ? (
                    <div className="py-10 text-center text-xs text-slate-400">Syncing roster with Supabase...</div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {filteredRoster.map(emp => {
                        const rev = reviewedThisMonthMap[emp.id];
                        const avg = rev ? ((rev.output_quality + rev.attendance + rev.teamwork) / 3).toFixed(1) : null;
                        return (
                          <div
                            key={emp.id}
                            className="flex items-center justify-between p-4 rounded-2xl bg-white/[0.025] hover:bg-white/[0.05] border border-white/[0.08] transition"
                          >
                            <div className="flex items-center gap-3.5 min-w-0">
                              <div className="h-10 w-10 rounded-xl bg-slate-800 border border-white/10 flex items-center justify-center text-xs font-bold text-cyan-300 shrink-0">
                                {getInitials(emp.name)}
                              </div>
                              <div className="min-w-0">
                                <div className="text-sm font-semibold text-white truncate">{emp.name}</div>
                                <div className="text-xs text-slate-400 truncate">{emp.role} · {emp.dept}</div>
                              </div>
                            </div>
                            <div className="flex items-center gap-2 shrink-0 ml-2">
                              {rev ? (
                                <span className="text-xs font-bold px-2.5 py-1 rounded-lg bg-emerald-500/15 text-emerald-300 border border-emerald-400/30">
                                  {avg} / 5
                                </span>
                              ) : (
                                <span className="text-[11px] font-medium px-2.5 py-1 rounded-lg bg-amber-500/15 text-amber-300 border border-amber-400/20">
                                  Pending
                                </span>
                              )}
                              <button
                                onClick={() => openReviewForEmployee(emp.id)}
                                className="inline-flex items-center gap-1 text-xs font-semibold bg-indigo-600/20 hover:bg-indigo-600 text-indigo-200 hover:text-white border border-indigo-400/30 px-3 py-1.5 rounded-xl transition"
                              >
                                {rev ? 'New Log' : 'Review'} <ChevronRight className="w-3.5 h-3.5" />
                              </button>
                              <button
                                onClick={() => handleDeleteEmployee(emp)}
                                title={`Delete ${emp.name}`}
                                className="p-1.5 rounded-xl bg-rose-500/10 hover:bg-rose-500/25 text-rose-400 hover:text-rose-300 border border-rose-500/20 transition"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            )}

            {mgrTab === 'review' && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <div className="lg:col-span-7 bg-slate-900/60 backdrop-blur-xl border border-white/10 rounded-3xl p-6 sm:p-7">
                  <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
                    <div>
                      <h2 className="text-lg font-bold text-white flex items-center gap-2">
                        <Layers className="w-5 h-5 text-cyan-400" />
                        {editingReviewId ? 'Edit Monthly Review' : 'Monthly Review Studio'}
                      </h2>
                      <p className="text-xs text-slate-400 mt-0.5">
                        {editingReviewId
                          ? 'Update scores or feedback below and save changes'
                          : 'Rate 1–5 across dimensions and audit your draft with AI before saving'}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      {editingReviewId && (
                        <button
                          type="button"
                          onClick={handleCancelEditReview}
                          className="text-xs px-3 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 border border-white/10 transition"
                        >
                          Cancel Edit
                        </button>
                      )}
                      <div className="px-3 py-1.5 rounded-xl bg-cyan-500/15 border border-cyan-400/30 text-cyan-200 text-xs font-bold">
                        Live Avg: {((scores.output_quality + scores.attendance + scores.teamwork) / 3).toFixed(1)} / 5
                      </div>
                    </div>
                  </div>

                  <form onSubmit={handleSubmitReview} className="space-y-5">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-medium text-slate-400 mb-1.5">Team Member</label>
                        <select
                          value={selectedEmpId}
                          disabled={Boolean(editingReviewId)}
                          onChange={e => {
                            setSelectedEmpId(e.target.value);
                            setAiDraftAudit(null);
                          }}
                          className="w-full bg-slate-950/90 border border-white/10 rounded-xl px-3.5 py-2.5 text-sm text-slate-100 focus:outline-none focus:border-cyan-400/60 disabled:opacity-60"
                        >
                          {employees.map(emp => (
                            <option key={emp.id} value={emp.id}>{emp.name} — {emp.role}</option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-400 mb-1.5">Review Month</label>
                        <input
                          type="month"
                          value={reviewMonth}
                          onChange={e => setReviewMonth(e.target.value)}
                          className="w-full bg-slate-950/90 border border-white/10 rounded-xl px-3.5 py-2.5 text-sm text-slate-100 focus:outline-none focus:border-cyan-400/60"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                      {[
                        { key: 'output_quality', label: 'Output Quality' },
                        { key: 'attendance', label: 'Attendance' },
                        { key: 'teamwork', label: 'Teamwork' }
                      ].map(dim => (
                        <div key={dim.key} className="bg-white/[0.03] border border-white/10 p-4 rounded-2xl">
                          <div className="flex justify-between items-center mb-2.5">
                            <span className="text-xs font-medium text-slate-300">{dim.label}</span>
                            <span className="text-sm font-bold text-cyan-300">{scores[dim.key]}/5</span>
                          </div>
                          <div className="flex gap-1.5">
                            {[1, 2, 3, 4, 5].map(num => (
                              <button
                                type="button"
                                key={num}
                                onClick={() => setScores(s => ({ ...s, [dim.key]: num }))}
                                className={`flex-1 py-1.5 rounded-lg text-xs font-bold transition ${
                                  scores[dim.key] === num
                                    ? 'bg-gradient-to-br from-indigo-500 to-cyan-500 text-white shadow-md shadow-indigo-500/30'
                                    : 'bg-slate-950/80 text-slate-400 hover:bg-white/10'
                                }`}
                              >
                                {num}
                              </button>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>

                    <div>
                      <div className="flex items-center justify-between mb-2">
                        <label className="text-xs font-medium text-slate-400">Written Feedback</label>
                        <button
                          type="button"
                          onClick={handleRunAiCoPilot}
                          disabled={analyzingDraft}
                          className="inline-flex items-center gap-1.5 text-xs font-semibold text-cyan-200 bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-400/30 px-3 py-1.5 rounded-xl transition disabled:opacity-50"
                        >
                          {analyzingDraft ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5 text-cyan-300" />}
                          {analyzingDraft ? 'Auditing Draft...' : 'AI Co-Pilot: Audit & Polish'}
                        </button>
                      </div>
                      <textarea
                        rows={4}
                        required
                        value={comment}
                        onChange={e => setComment(e.target.value)}
                        placeholder="Write specific observations on deliverables, ownership, and collaboration..."
                        className="w-full bg-slate-950/90 border border-white/10 rounded-2xl p-3.5 text-sm text-slate-100 focus:outline-none focus:border-cyan-400/60"
                      />
                    </div>

                    {aiDraftAudit && (
                      <div className="bg-slate-950/90 border border-cyan-400/30 rounded-2xl p-4 space-y-3 text-sm">
                        <div className="flex items-start gap-2.5">
                          {aiDraftAudit.isConsistent ? (
                            <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                          ) : (
                            <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                          )}
                          <div>
                            <span className={`text-xs font-bold uppercase tracking-wider ${
                              aiDraftAudit.isConsistent ? 'text-emerald-400' : 'text-amber-400'
                            }`}>
                              {aiDraftAudit.isConsistent ? 'Score-Comment Aligned' : 'Score Mismatch Flagged'}
                            </span>
                            <p className="text-xs text-slate-300 mt-0.5">{aiDraftAudit.consistencyNote}</p>
                          </div>
                        </div>
                        <div className="bg-white/[0.03] p-3.5 rounded-xl border border-white/10">
                          <div className="flex items-center justify-between mb-1.5">
                            <span className="text-xs font-semibold text-cyan-300">Suggested Specific Rewrite</span>
                            <button
                              type="button"
                              onClick={() => setComment(aiDraftAudit.improvedComment)}
                              className="text-xs bg-indigo-600 hover:bg-indigo-500 text-white px-3 py-1 rounded-lg font-medium transition"
                            >
                              Use Rewrite
                            </button>
                          </div>
                          <p className="text-xs text-slate-200 leading-relaxed">{aiDraftAudit.improvedComment}</p>
                        </div>
                        {aiDraftAudit.actionPlan?.length > 0 && (
                          <div className="pt-1">
                            <div className="text-xs font-semibold text-amber-300 mb-1">Recommended 30-Day Coaching Steps:</div>
                            <ul className="list-disc list-inside text-xs text-slate-300 space-y-1">
                              {aiDraftAudit.actionPlan.map((step, i) => <li key={i}>{step}</li>)}
                            </ul>
                          </div>
                        )}
                      </div>
                    )}

                    <button
                      type="submit"
                      disabled={submitting}
                      className={`w-full text-white font-semibold py-3 rounded-2xl flex items-center justify-center gap-2 transition shadow-lg disabled:opacity-50 ${
                        editingReviewId
                          ? 'bg-gradient-to-r from-amber-600 to-orange-600 hover:from-amber-500 hover:to-orange-500 shadow-amber-600/25'
                          : 'bg-gradient-to-r from-indigo-600 to-cyan-600 hover:from-indigo-500 hover:to-cyan-500 shadow-indigo-600/25'
                      }`}
                    >
                      <Send className="w-4 h-4" />
                      {submitting
                        ? 'Saving to Supabase...'
                        : editingReviewId
                        ? 'Update Monthly Review'
                        : 'Submit Monthly Review'}
                    </button>
                  </form>
                </div>

                {/* PAST REVIEWS WITH EDIT & DELETE */}
                <div className="lg:col-span-5 bg-slate-900/60 backdrop-blur-xl border border-white/10 rounded-3xl p-6">
                  <h3 className="font-bold text-sm text-white mb-1 flex items-center gap-2">
                    <Clock className="w-4 h-4 text-indigo-400" />
                    Past Reviews for {employees.find(e => e.id === selectedEmpId)?.name}
                  </h3>
                  <p className="text-xs text-slate-400 mb-4">Edit or delete any logged review below</p>
                  {selectedEmployeeHistory.length === 0 ? (
                    <div className="p-8 rounded-2xl bg-white/[0.02] border border-white/[0.06] text-center text-xs text-slate-400">
                      No previous check-ins recorded for this employee yet.
                    </div>
                  ) : (
                    <div className="space-y-3 max-h-[460px] overflow-y-auto pr-1">
                      {selectedEmployeeHistory.map(rev => {
                        const avg = ((rev.output_quality + rev.attendance + rev.teamwork) / 3).toFixed(1);
                        const isBeingEdited = editingReviewId === rev.id;
                        return (
                          <div
                            key={rev.id}
                            className={`p-4 rounded-2xl border transition ${
                              isBeingEdited
                                ? 'bg-amber-500/10 border-amber-400/50'
                                : 'bg-white/[0.03] border-white/[0.08]'
                            }`}
                          >
                            <div className="flex items-center justify-between mb-2">
                              <div className="flex items-center gap-2">
                                <span className="text-xs font-bold text-white">{rev.review_month}</span>
                                <span className="text-xs font-bold px-2 py-0.5 rounded-lg bg-cyan-500/15 text-cyan-300">
                                  Avg {avg}/5
                                </span>
                              </div>
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => handleStartEditReview(rev)}
                                  title="Edit Review"
                                  className="p-1.5 rounded-lg bg-indigo-500/15 hover:bg-indigo-500/30 text-indigo-300 border border-indigo-400/20 transition"
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteReview(rev)}
                                  title="Delete Review"
                                  className="p-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/30 text-rose-300 border border-rose-400/20 transition"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                            <div className="flex gap-3 text-[11px] text-slate-400 mb-2">
                              <span>Output: <strong className="text-slate-200">{rev.output_quality}</strong></span>
                              <span>Attendance: <strong className="text-slate-200">{rev.attendance}</strong></span>
                              <span>Teamwork: <strong className="text-slate-200">{rev.teamwork}</strong></span>
                            </div>
                            <p className="text-xs text-slate-300 leading-relaxed">{rev.comment}</p>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            )}

            {mgrTab === 'ai' && (
              <div className="max-w-4xl mx-auto bg-slate-900/60 backdrop-blur-xl border border-white/10 rounded-3xl p-6 sm:p-8 space-y-6">
                <div>
                  <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-cyan-500/10 border border-cyan-400/20 text-cyan-300 text-xs font-semibold mb-3">
                    <Sparkles className="w-3.5 h-3.5" /> Natural-Language HR Analytics
                  </div>
                  <h2 className="text-xl font-bold text-white">Ask Crystal AI About Your Team</h2>
                  <p className="text-xs text-slate-400 mt-1">Query live Supabase check-ins for {CURRENT_MONTH} in plain English</p>
                </div>
                <form onSubmit={handleAskHr} className="flex flex-col sm:flex-row gap-3">
                  <input
                    type="text"
                    value={hrQuestion}
                    onChange={e => setHrQuestion(e.target.value)}
                    placeholder="e.g., Who hasn't been reviewed this month? or Who needs coaching?"
                    className="flex-1 bg-slate-950/90 border border-white/10 rounded-2xl px-4 py-3 text-sm focus:outline-none focus:border-cyan-400/60"
                  />
                  <button
                    type="submit"
                    disabled={askingHr}
                    className="bg-gradient-to-r from-indigo-600 to-cyan-600 hover:from-indigo-500 hover:to-cyan-500 px-6 py-3 rounded-2xl text-sm font-semibold flex items-center justify-center gap-2 transition"
                  >
                    {askingHr ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />} Ask AI
                  </button>
                </form>
                <div className="flex flex-wrap gap-2">
                  {[
                    "Who hasn't been reviewed this month?",
                    'Who scored highest in Teamwork?',
                    'Who needs coaching support based on low scores?',
                    'Give me a 3-bullet executive summary of this month'
                  ].map(preset => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setHrQuestion(preset)}
                      className="text-xs bg-white/5 hover:bg-white/10 border border-white/10 text-slate-300 px-3 py-1.5 rounded-full transition"
                    >
                      {preset}
                    </button>
                  ))}
                </div>
                {hrAnswer && (
                  <div className="p-5 rounded-2xl bg-slate-950/90 border border-cyan-400/30 text-sm text-slate-200 whitespace-pre-line leading-relaxed">
                    {hrAnswer}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* EMPLOYEE WORKSPACE */}
        {currentUser.role === 'employee' && (
          <div className="max-w-5xl mx-auto space-y-6">
            <div className="bg-slate-900/60 backdrop-blur-xl border border-white/10 rounded-3xl p-6 sm:p-7">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h2 className="text-2xl font-bold text-white">Welcome back, {currentUser.name.split(' ')[0]}</h2>
                  <p className="text-xs text-slate-400 mt-1">
                    {currentUser.title} · {currentUser.dept} · {myReviews.length} monthly check-ins logged
                  </p>
                </div>
                <button
                  onClick={handleSummarizeMyTrend}
                  disabled={summarizingTrend || myReviews.length === 0}
                  className="inline-flex items-center gap-2 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 disabled:opacity-50 text-white text-xs font-semibold px-4 py-2.5 rounded-xl transition shadow-lg shadow-emerald-600/20"
                >
                  {summarizingTrend ? <Loader2 className="w-4 h-4 animate-spin" /> : <TrendingUp className="w-4 h-4" />}
                  {summarizingTrend ? 'Analyzing Trajectory...' : 'AI 3-Month Trend Summary'}
                </button>
              </div>
              {trajectorySummary && (
                <div className="mt-5 p-4 rounded-2xl bg-emerald-950/30 border border-emerald-400/30 flex gap-3">
                  <Sparkles className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
                  <div>
                    <div className="text-xs font-semibold text-emerald-300 mb-1">AI Growth Synthesis</div>
                    <p className="text-sm text-slate-200 leading-relaxed">{trajectorySummary}</p>
                  </div>
                </div>
              )}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              {[
                { label: 'Overall Average', val: myStats.overall === '—' ? '—' : `${myStats.overall} / 5`, accent: 'text-emerald-300' },
                { label: 'Output Quality', val: myStats.output === '—' ? '—' : `${myStats.output} / 5`, accent: 'text-cyan-300' },
                { label: 'Teamwork', val: myStats.teamwork === '—' ? '—' : `${myStats.teamwork} / 5`, accent: 'text-indigo-300' },
                { label: 'Top Strength', val: myStats.strongest, accent: 'text-white' }
              ].map((kpi, i) => (
                <div key={i} className="bg-slate-900/60 backdrop-blur-xl border border-white/10 rounded-2xl p-4">
                  <div className="text-[11px] text-slate-400 mb-1">{kpi.label}</div>
                  <div className={`text-lg sm:text-xl font-bold ${kpi.accent}`}>{kpi.val}</div>
                </div>
              ))}
            </div>

            {chartReviews.length > 0 && (
              <div className="bg-slate-900/60 backdrop-blur-xl border border-white/10 rounded-3xl p-6">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-6">
                  <div>
                    <h3 className="text-sm font-bold text-white">Score Progression by Month</h3>
                    <p className="text-xs text-slate-400">Visual comparison across all 3 performance dimensions</p>
                  </div>
                  <div className="flex items-center gap-4 text-[11px] text-slate-400">
                    <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-indigo-500" /> Output</span>
                    <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-cyan-400" /> Attendance</span>
                    <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-emerald-400" /> Teamwork</span>
                  </div>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-4 items-end h-44 pt-4">
                  {chartReviews.map(rev => (
                    <div key={rev.id} className="flex flex-col items-center gap-2 h-full justify-end">
                      <div className="flex items-end gap-1.5 h-32 w-full justify-center">
                        <div title={`Output: ${rev.output_quality}/5`} className="w-4 rounded-t-md bg-indigo-500/90" style={{ height: `${(rev.output_quality / 5) * 100}%` }} />
                        <div title={`Attendance: ${rev.attendance}/5`} className="w-4 rounded-t-md bg-cyan-400/90" style={{ height: `${(rev.attendance / 5) * 100}%` }} />
                        <div title={`Teamwork: ${rev.teamwork}/5`} className="w-4 rounded-t-md bg-emerald-400/90" style={{ height: `${(rev.teamwork / 5) * 100}%` }} />
                      </div>
                      <span className="text-[11px] font-medium text-slate-400">{rev.review_month}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {myReviews.length === 0 ? (
              <div className="bg-slate-900/60 backdrop-blur-xl border border-white/10 rounded-3xl p-12 text-center text-slate-400 text-sm">
                No monthly check-ins logged for {currentUser.name} yet. Switch to the Manager Portal to submit one.
              </div>
            ) : (
              <div className="relative pl-7 border-l-2 border-emerald-500/30 space-y-6 ml-3">
                {myReviews.map(rev => {
                  const avg = ((rev.output_quality + rev.attendance + rev.teamwork) / 3).toFixed(1);
                  return (
                    <div key={rev.id} className="relative bg-slate-900/60 backdrop-blur-xl border border-white/10 rounded-3xl p-6">
                      <span className="absolute -left-[37px] top-7 h-4 w-4 rounded-full bg-gradient-to-br from-emerald-400 to-cyan-400 ring-4 ring-[#050811]" />
                      <div className="flex flex-wrap items-center justify-between gap-2 mb-5">
                        <div className="flex items-center gap-2.5">
                          <Calendar className="w-4 h-4 text-emerald-400" />
                          <span className="font-bold text-base text-white">{rev.review_month}</span>
                          <span className="text-xs text-slate-400">· Logged {new Date(rev.created_at).toLocaleDateString()}</span>
                        </div>
                        <div className="flex items-center gap-1.5 bg-emerald-500/15 border border-emerald-400/30 text-emerald-300 px-3.5 py-1 rounded-full text-xs font-bold">
                          <Award className="w-3.5 h-3.5" /> Overall {avg} / 5.0
                        </div>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-5">
                        {[
                          { label: 'Output Quality', val: rev.output_quality, bar: 'from-indigo-500 to-indigo-400' },
                          { label: 'Attendance', val: rev.attendance, bar: 'from-cyan-500 to-cyan-400' },
                          { label: 'Teamwork', val: rev.teamwork, bar: 'from-emerald-500 to-emerald-400' }
                        ].map(metric => (
                          <div key={metric.label} className="bg-slate-950/70 border border-white/[0.08] p-3.5 rounded-2xl">
                            <div className="flex justify-between text-xs mb-2">
                              <span className="text-slate-400">{metric.label}</span>
                              <span className="font-bold text-white">{metric.val}/5</span>
                            </div>
                            <div className="h-1.5 w-full bg-slate-800 rounded-full overflow-hidden">
                              <div className={`h-full bg-gradient-to-r ${metric.bar} rounded-full`} style={{ width: `${(metric.val / 5) * 100}%` }} />
                            </div>
                          </div>
                        ))}
                      </div>
                      <div className="bg-white/[0.03] rounded-2xl p-4 border border-white/[0.08]">
                        <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-400 mb-1.5">
                          <MessageSquare className="w-3.5 h-3.5 text-emerald-400" /> Manager Feedback
                        </div>
                        <p className="text-sm text-slate-200 leading-relaxed">{rev.comment}</p>
                      </div>
                      {rev.ai_insights?.actionPlan?.length > 0 && (
                        <div className="mt-4 bg-amber-500/5 border border-amber-400/20 rounded-2xl p-4">
                          <div className="text-xs font-semibold text-amber-300 mb-1.5">Recommended 30-Day Growth Steps</div>
                          <ul className="list-disc list-inside text-xs text-slate-300 space-y-1">
                            {rev.ai_insights.actionPlan.map((step, idx) => <li key={idx}>{step}</li>)}
                          </ul>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </main>

      <footer className="relative z-10 py-4 text-center text-[11px] text-slate-500 border-t border-white/5">
        Crystal People Lite · Designed by Kaushik Ghosh
      </footer>
    </div>
  );
}