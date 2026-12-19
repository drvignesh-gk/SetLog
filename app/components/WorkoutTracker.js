"use client";

import React, { useState, useEffect, useCallback, useRef } from "react";
import { Plus, X, Dumbbell, ClipboardList, Trash2, TrendingUp, ArrowRight, LayoutDashboard, Scale, GripVertical, Download, Moon, Lock, Edit3, CheckCircle } from "lucide-react";
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from "recharts";

const ACCENT = "#3B6EF5";
const STEEL = "#5B87C9";
const GOLD = "#F5C518";
const SET_TINTS = [
  { bg: "rgba(181,212,244,0.14)", text: "#B5D4F4" },
  { bg: "rgba(133,183,235,0.18)", text: "#85B7EB" },
  { bg: "rgba(55,138,221,0.22)", text: "#5CA0E8" },
  { bg: "rgba(24,95,165,0.32)", text: "#7FB4EE" },
];
const LB_PER_KG = 2.20462;

function round1(n) {
  return Math.round(n * 10) / 10;
}
// kg (from the DB) -> a display string in the given unit
function kgToDisplay(kg, unit) {
  if (kg === null || kg === undefined || kg === "") return "";
  const n = typeof kg === "number" ? kg : parseFloat(kg);
  if (isNaN(n)) return "";
  return unit === "kg" ? String(n) : String(round1(n * LB_PER_KG));
}
// a display string (in the given unit) -> kg for the API
function displayToKg(val, unit) {
  const n = parseFloat(val);
  if (isNaN(n)) return null;
  return unit === "kg" ? n : n / LB_PER_KG;
}
// Bulk-convert an already-loaded display string between units (used on unit toggle)
function convertDisplay(val, fromUnit, toUnit) {
  if (fromUnit === toUnit) return val;
  const n = parseFloat(val);
  if (isNaN(n)) return val;
  const factor = fromUnit === "kg" ? LB_PER_KG : 1 / LB_PER_KG;
  return String(round1(n * factor));
}

function todayStr() {
  return new Date().toISOString().slice(0, 10);
}
function getWeekStart(dateStr) {
  const d = new Date(dateStr + "T00:00:00");
  const day = (d.getDay() + 6) % 7; // Mon = 0
  d.setDate(d.getDate() - day);
  return d;
}
function getWeekKey(dateStr) {
  return getWeekStart(dateStr).toISOString().slice(0, 10);
}
function weekLabel(dateStr) {
  const start = getWeekStart(dateStr);
  const end = new Date(start);
  end.setDate(end.getDate() + 6);
  const fmt = (dt) => dt.toLocaleDateString(undefined, { month: "short", day: "numeric" });
  return `${fmt(start)} \u2013 ${fmt(end)}`;
}
function monthKey(dateStr) {
  return dateStr.slice(0, 7);
}
function monthLabel(monthKeyStr) {
  const d = new Date(monthKeyStr + "-01T00:00:00");
  return d.toLocaleDateString(undefined, { month: "long", year: "numeric" });
}
function shiftMonth(monthKeyStr, delta) {
  const [y, m] = monthKeyStr.split("-").map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}
// Mon-Sun calendar grid for a given "YYYY-MM", including prev/next month overflow days
function getCalendarGrid(monthKeyStr) {
  const [y, m] = monthKeyStr.split("-").map(Number);
  const firstOfMonth = new Date(y, m - 1, 1);
  const startOffset = (firstOfMonth.getDay() + 6) % 7; // Mon = 0
  const gridStart = new Date(y, m - 1, 1 - startOffset);
  const days = [];
  for (let i = 0; i < 42; i++) {
    const d = new Date(gridStart);
    d.setDate(gridStart.getDate() + i);
    const dateStr = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    days.push({ dateStr, dayNum: d.getDate(), inMonth: d.getMonth() === m - 1 });
  }
  // Trim trailing all-overflow week rows
  while (days.length > 35 && days.slice(-7).every((d) => !d.inMonth)) {
    days.splice(-7, 7);
  }
  return days;
}
// Best-match group label for a logged date, based on which group's drills overlap most
// with what was actually logged. >=50% overlap with a group's drill list -> that group's
// name; otherwise "Custom" if anything was logged; null if nothing was logged.
function groupLabelForDate(rows, groupsList) {
  if (!rows || rows.length === 0) return null;
  const loggedNames = new Set(rows.map((r) => r.name.trim().toLowerCase()));
  let best = null;
  groupsList.forEach((g) => {
    if (g.drills.length === 0) return;
    const matchCount = g.drills.filter((d) => loggedNames.has(d.name.trim().toLowerCase())).length;
    const score = matchCount / g.drills.length;
    if (!best || score > best.score) best = { name: g.name, score };
  });
  if (best && best.score >= 0.5) return best.name;
  return "Custom";
}

// Estimated 1RM (Epley) — combines weight and reps into one comparable score.
// Unit-agnostic as long as every value fed in is in the same unit (which it always
// is here, since local state is kept in the current display unit for all dates).
function combinedScore(weight, reps) {
  return weight * (1 + reps / 30);
}
function bestSetForDrill(logs, dates, drillName) {
  let best = null;
  const target = drillName.trim().toLowerCase();
  dates.forEach((dateStr) => {
    (logs[dateStr] || []).forEach((row) => {
      if (row.name.trim().toLowerCase() !== target) return;
      row.sets.forEach((s) => {
        const w = parseFloat(s.weight);
        const r = parseFloat(s.reps);
        if (!isNaN(w) && !isNaN(r) && w > 0 && r > 0) {
          const score = combinedScore(w, r);
          if (!best || score > best.score) best = { weight: w, reps: r, score };
        }
      });
    });
  });
  return best;
}
const SKIP_PENALTY = 1; // percentage points per extra skipped drill (end week vs start week)

function weekDrillInfo(logs, dates, drillName) {
  const target = drillName.trim().toLowerCase();
  const best = bestSetForDrill(logs, dates, drillName);
  let skipped = false;
  dates.forEach((d) => {
    (logs[d] || []).forEach((row) => {
      if (row.skipped && row.name.trim().toLowerCase() === target) skipped = true;
    });
  });
  return { best, skipped: !best && skipped };
}

// Compares two weeks for one group. Drills = library drills plus anything logged on that group's days.
function compareWeeks(logs, groupsList, groupName, startDates, endDates) {
  const g = groupsList.find((x) => x.name === groupName);
  const names = [];
  const seen = new Set();
  const add = (n) => {
    const k = (n || "").trim().toLowerCase();
    if (!k || seen.has(k)) return;
    seen.add(k);
    names.push(n.trim());
  };
  if (g) g.drills.forEach((d) => add(d.name));
  [...startDates, ...endDates].forEach((d) => {
    const rows = logs[d] || [];
    if (rows.length && groupLabelForDate(rows, groupsList) === groupName) rows.forEach((r) => add(r.name));
  });
  const rows = names.map((drillName) => {
    const start = weekDrillInfo(logs, startDates, drillName);
    const end = weekDrillInfo(logs, endDates, drillName);
    const pct = start.best && end.best && start.best.score > 0 ? ((end.best.score - start.best.score) / start.best.score) * 100 : null;
    let status = "none";
    if (start.best && end.best) status = "matched";
    else if (end.skipped) status = "skipped";
    else if (end.best && !start.best) status = "new";
    else if (start.best && !end.best) status = "notlogged";
    return { drillName, start: start.best, end: end.best, startSkipped: start.skipped, endSkipped: end.skipped, pct, status };
  });
  const matched = rows.filter((r) => r.pct !== null);
  const strengthPct = matched.length ? matched.reduce((a, r) => a + r.pct, 0) / matched.length : null;
  const startDone = rows.filter((r) => r.start).length;
  const endDone = rows.filter((r) => r.end).length;
  const startSkipped = rows.filter((r) => r.startSkipped).length;
  const endSkipped = rows.filter((r) => r.endSkipped).length;
  const skipAdj = -SKIP_PENALTY * (endSkipped - startSkipped);
  const hasBasis = strengthPct !== null || endSkipped !== startSkipped;
  const headline = hasBasis ? (strengthPct ?? 0) + skipAdj : null;
  return { rows, matchedCount: matched.length, strengthPct, skipAdj, headline, startDone, endDone, startSkipped, endSkipped };
}

async function api(path, opts) {
  const res = await fetch(path, {
    headers: { "Content-Type": "application/json" },
    ...opts,
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error || `Request failed: ${path}`);
  }
  return res.json();
}

export default function WorkoutTracker() {
  const [loading, setLoading] = useState(true);
  // Synchronous guard against duplicate submissions (double-click, repeated Enter while a
  // request is still in flight). A ref is used instead of state because the check must be
  // instantaneous — state updates are async and wouldn't block a second click in time.
  const pendingRef = useRef(new Set());
  function withLock(key, fn) {
    if (pendingRef.current.has(key)) return;
    pendingRef.current.add(key);
    Promise.resolve(fn()).finally(() => pendingRef.current.delete(key));
  }
  const [loadError, setLoadError] = useState("");

  const [tab, setTab] = useState("log");
  const [weightUnit, setWeightUnit] = useState("kg");

  // groupsList: [{ id, name, drills: [{id, name}] }]
  const [groupsList, setGroupsList] = useState([]);
  const [date, setDate] = useState(todayStr());
  const [selectedLogGroup, setSelectedLogGroup] = useState("");
  // logs: { [date]: [{ id, name, sets: [{ id, weight, reps }] }] } — weight/reps in current weightUnit
  const [logs, setLogs] = useState({});
  // bodyWeights: { [date]: displayValue } — in current weightUnit
  const [bodyWeights, setBodyWeights] = useState({});

  const [newGroupName, setNewGroupName] = useState("");
  const [newDrillDraft, setNewDrillDraft] = useState({});
  const [dragInfo, setDragInfo] = useState(null); // { groupId, index }
  const [dragOverIndex, setDragOverIndex] = useState(null);

  const [progGroup, setProgGroup] = useState("");
  const [progStartWeek, setProgStartWeek] = useState("");
  const [progEndWeek, setProgEndWeek] = useState("");

  const [weightMonth, setWeightMonth] = useState("");

  const [dashMonth, setDashMonth] = useState(todayStr().slice(0, 7));
  const [dashGroup, setDashGroup] = useState("");
  const [dashboardView, setDashboardView] = useState("monthly"); // "monthly" | "progress" | "weight"
  const [bodyWeightView, setBodyWeightView] = useState("monthly"); // "monthly" | "all"
  const [calendarPopupDate, setCalendarPopupDate] = useState(null);
  const [restDays, setRestDays] = useState([]); // array of date strings
  const [lockedDays, setLockedDays] = useState([]); // array of date strings

  // ---- Initial load ----
  useEffect(() => {
    (async () => {
      try {
        const [settingsRes, groupsRes, entriesRes, weightsRes, restDaysRes, lockedDaysRes] = await Promise.all([
          api("/api/settings"),
          api("/api/groups"),
          api("/api/entries?all=1"),
          api("/api/body-weights"),
          api("/api/rest-days"),
          api("/api/locked-days"),
        ]);

        const unit = settingsRes.settings.weight_unit;
        setWeightUnit(unit);
        setGroupsList(groupsRes.groups);
        setRestDays(restDaysRes.restDays);
        setLockedDays(lockedDaysRes.lockedDays);

        const logsObj = {};
        entriesRes.entries.forEach((e) => {
          if (!logsObj[e.entry_date]) logsObj[e.entry_date] = [];
          logsObj[e.entry_date].push({
            id: e.id,
            name: e.drill_name,
            skipped: !!e.skipped,
            sets: [1, 2, 3, 4].map((n) => {
              const s = e.sets.find((x) => x.set_number === n);
              return {
                id: s ? s.id : null,
                weight: s ? kgToDisplay(s.weight_kg, unit) : "",
                reps: s && s.reps != null ? String(s.reps) : "",
              };
            }),
          });
        });
        setLogs(logsObj);

        const bw = {};
        weightsRes.bodyWeights.forEach((w) => {
          bw[w.entry_date] = kgToDisplay(w.weight_kg, unit);
        });
        setBodyWeights(bw);
      } catch (err) {
        setLoadError(err.message || "Failed to load data");
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const dayRows = logs[date] || [];

  const weekMap = {};
  Object.keys(logs)
    .sort()
    .forEach((dateStr) => {
      if (!(logs[dateStr] || []).some((r) => !r.skipped)) return;
      const key = getWeekKey(dateStr);
      if (!weekMap[key]) weekMap[key] = { key, label: weekLabel(dateStr), dates: [] };
      weekMap[key].dates.push(dateStr);
    });
  const weeksList = Object.values(weekMap).sort((a, b) => (a.key < b.key ? -1 : 1));

  const startWeekObj = weeksList.find((w) => w.key === progStartWeek);
  const endWeekObj = weeksList.find((w) => w.key === progEndWeek);
  const groupDrillNames = (groupName) => {
    const g = groupsList.find((g) => g.name === groupName);
    return g ? g.drills.map((d) => d.name) : [];
  };
  const progCmp =
    progGroup && startWeekObj && endWeekObj ? compareWeeks(logs, groupsList, progGroup, startWeekObj.dates, endWeekObj.dates) : null;
  const progressRows = progCmp ? progCmp.rows.filter((r) => r.status !== "none" || r.startSkipped) : [];
  const overallPct = progCmp ? progCmp.headline : null;

  const monthSet = new Set();
  Object.keys(logs).forEach((d) => {
    if ((logs[d] || []).length > 0) monthSet.add(monthKey(d));
  });
  const monthsList = Array.from(monthSet).sort();

  const workoutDaysInMonth = dashMonth
    ? Object.keys(logs).filter((d) => monthKey(d) === dashMonth && (logs[d] || []).some((r) => !r.skipped)).length
    : 0;
  const monthWeeks = dashMonth ? weeksList.filter((w) => w.dates.some((d) => monthKey(d) === dashMonth)) : [];
  let runningIndex = null;
  const weekProgression = monthWeeks.map((w, i) => {
    const prev = i > 0 ? monthWeeks[i - 1] : null;
    const cmp = dashGroup && prev ? compareWeeks(logs, groupsList, dashGroup, prev.dates, w.dates) : null;
    const own = dashGroup ? compareWeeks(logs, groupsList, dashGroup, [], w.dates) : null;
    const hasData = !!own && (own.endDone > 0 || own.endSkipped > 0);
    const pct = cmp ? cmp.headline : null;
    if (hasData) {
      if (runningIndex === null) runningIndex = 100;
      else if (pct !== null) runningIndex = runningIndex * (1 + pct / 100);
    }
    return { week: w, hasData, pct, index: hasData ? runningIndex : null, done: own ? own.endDone : 0, skipped: own ? own.endSkipped : 0 };
  });
  const chartData = weekProgression.filter((wp) => wp.index !== null).map((wp) => ({ week: wp.week.label, score: Math.round(wp.index * 10) / 10 }));

  const weightDates = Object.keys(bodyWeights).sort();
  const firstWeight = weightDates.length ? parseFloat(bodyWeights[weightDates[0]]) : null;
  const lastWeight = weightDates.length ? parseFloat(bodyWeights[weightDates[weightDates.length - 1]]) : null;
  const weightPct = firstWeight && lastWeight && firstWeight > 0 ? ((lastWeight - firstWeight) / firstWeight) * 100 : null;

  const weightMonthSet = new Set(Object.keys(bodyWeights).map(monthKey));
  const weightMonthsList = Array.from(weightMonthSet).sort();
  const activeWeightMonth = weightMonth || weightMonthsList[weightMonthsList.length - 1] || "";
  const monthWeightDates = activeWeightMonth ? Object.keys(bodyWeights).filter((d) => monthKey(d) === activeWeightMonth).sort() : [];
  const weightChartDates = bodyWeightView === "all" ? weightDates : monthWeightDates;
  const weightChartData = weightChartDates.map((d) => ({ date: d.slice(5), weight: parseFloat(bodyWeights[d]) })).filter((r) => !isNaN(r.weight));
  const wcFirst = weightChartData.length ? weightChartData[0].weight : null;
  const wcLast = weightChartData.length ? weightChartData[weightChartData.length - 1].weight : null;
  const wcDelta = wcFirst !== null && wcLast !== null ? wcLast - wcFirst : null;
  const wcPct = wcFirst && wcDelta !== null ? (wcDelta / wcFirst) * 100 : null;
  const monthStartWeight = monthWeightDates.length ? parseFloat(bodyWeights[monthWeightDates[0]]) : null;
  const monthEndWeight = monthWeightDates.length ? parseFloat(bodyWeights[monthWeightDates[monthWeightDates.length - 1]]) : null;
  const monthWeightPct =
    monthStartWeight && monthEndWeight && monthStartWeight > 0 ? ((monthEndWeight - monthStartWeight) / monthStartWeight) * 100 : null;

  const calendarDays = getCalendarGrid(dashMonth);
  const calendarPopupRows = calendarPopupDate ? logs[calendarPopupDate] || [] : [];
  const calendarPopupGroupLabel = calendarPopupDate ? groupLabelForDate(calendarPopupRows, groupsList) : null;
  const isRestDay = (dateStr) => restDays.includes(dateStr);
  const calendarPopupIsRest = calendarPopupDate ? isRestDay(calendarPopupDate) : false;
  const isLocked = (dateStr) => lockedDays.includes(dateStr);

  // Monday prompt: based on whichever date is selected in Daily Log, not just today
  const selectedDateIsMonday = new Date(date + "T00:00:00").getDay() === 1;
  const showMondayWeightPrompt = selectedDateIsMonday && !bodyWeights[date];

  // ---- Mutations ----

  async function handleUnitChange(newUnit) {
    if (newUnit === weightUnit) return;
    setLogs((prev) => {
      const next = {};
      Object.keys(prev).forEach((d) => {
        next[d] = prev[d].map((row) => ({
          ...row,
          sets: row.sets.map((s) => ({ ...s, weight: convertDisplay(s.weight, weightUnit, newUnit) })),
        }));
      });
      return next;
    });
    setBodyWeights((prev) => {
      const next = {};
      Object.keys(prev).forEach((d) => {
        next[d] = convertDisplay(prev[d], weightUnit, newUnit);
      });
      return next;
    });
    setWeightUnit(newUnit);
    try {
      await api("/api/settings", { method: "PUT", body: JSON.stringify({ weight_unit: newUnit }) });
    } catch (err) {
      setLoadError(err.message);
    }
  }

  function updateDailyWeightLocal(val) {
    setBodyWeights((prev) => ({ ...prev, [date]: val }));
  }

  async function commitDailyWeight() {
    const val = bodyWeights[date];
    const w = parseFloat(val);
    if (isNaN(w) || w <= 0) return;
    try {
      await api("/api/body-weights", {
        method: "POST",
        body: JSON.stringify({ entry_date: date, weight_kg: displayToKg(val, weightUnit) }),
      });
    } catch (err) {
      setLoadError(err.message);
    }
  }

  const rowHasSets = (r) => r.sets.some((s) => s.weight !== "" || s.reps !== "");

  async function setRowSkipped(rowId, value) {
    setLogs((prev) => ({
      ...prev,
      [date]: (prev[date] || []).map((r) =>
        r.id === rowId
          ? { ...r, skipped: value, sets: value ? r.sets.map((s) => ({ ...s, weight: "", reps: "" })) : r.sets }
          : r
      ),
    }));
  }

  async function toggleSkip(row) {
    if (isLocked(date)) return;
    const next = !row.skipped;
    if (next && rowHasSets(row)) {
      if (!window.confirm(`Skipping "${row.name || "this drill"}" will clear the weights and reps entered for it. Continue?`)) return;
    }
    await setRowSkipped(row.id, next);
    try {
      await api(`/api/entries/${row.id}`, { method: "PUT", body: JSON.stringify({ skipped: next }) });
      if (next) {
        await Promise.all(
          row.sets.filter((s) => s.id).map((s) => api(`/api/sets/${s.id}`, { method: "PUT", body: JSON.stringify({ weight_kg: "", reps: "" }) }))
        );
      }
    } catch (err) {
      setLoadError(err.message);
    }
  }

  async function lockDay() {
    // Any drill left blank at lock time counts as skipped
    const blanks = (logs[date] || []).filter((r) => !r.skipped && !rowHasSets(r));
    if (blanks.length) {
      setLogs((prev) => ({ ...prev, [date]: (prev[date] || []).map((r) => (blanks.some((b) => b.id === r.id) ? { ...r, skipped: true } : r)) }));
      try {
        await Promise.all(blanks.map((r) => api(`/api/entries/${r.id}`, { method: "PUT", body: JSON.stringify({ skipped: true }) })));
      } catch (err) {
        setLoadError(err.message);
      }
    }
    setLockedDays((prev) => [...prev, date]);
    try {
      await api("/api/locked-days", { method: "POST", body: JSON.stringify({ entry_date: date }) });
    } catch (err) {
      setLoadError(err.message);
    }
  }

  async function unlockDay() {
    setLockedDays((prev) => prev.filter((d) => d !== date));
    try {
      await api(`/api/locked-days/${date}`, { method: "DELETE" });
    } catch (err) {
      setLoadError(err.message);
    }
  }

  function downloadCSV(filename, rows) {
    const csv = rows.map((row) => row.map((cell) => `"${String(cell ?? "").replace(/"/g, '""')}"`).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  function exportWorkoutsCSV() {
    const rows = [["Date", "Workout Day", "Drill", "Set", `Weight (${weightUnit})`, "Reps", "Skipped"]];
    Object.keys(logs)
      .sort()
      .forEach((d) => {
        const dayRowsForDate = logs[d] || [];
        if (dayRowsForDate.length === 0) return;
        const groupLabel = groupLabelForDate(dayRowsForDate, groupsList) || "";
        dayRowsForDate.forEach((row) => {
          if (row.skipped) {
            rows.push([d, groupLabel, row.name, "", "", "", "yes"]);
            return;
          }
          row.sets.forEach((s, i) => {
            if (s.weight === "" && s.reps === "") return;
            rows.push([d, groupLabel, row.name, i + 1, s.weight, s.reps, ""]);
          });
        });
      });
    downloadCSV("setlog-workouts.csv", rows);
  }

  function exportBodyWeightCSV() {
    const rows = [["Date", `Weight (${weightUnit})`]];
    Object.keys(bodyWeights)
      .sort()
      .forEach((d) => rows.push([d, bodyWeights[d]]));
    downloadCSV("setlog-bodyweight.csv", rows);
  }

  function exportAllCSV() {
    exportWorkoutsCSV();
    exportBodyWeightCSV();
  }

  function setDayRows(rows) {
    setLogs((prev) => ({ ...prev, [date]: rows }));
  }

  async function unmarkRestDay(dateStr) {
    if (!restDays.includes(dateStr)) return;
    setRestDays((prev) => prev.filter((d) => d !== dateStr));
    try {
      await api(`/api/rest-days/${dateStr}`, { method: "DELETE" });
    } catch (err) {
      setLoadError(err.message);
    }
  }

  async function toggleRestDay() {
    if (isRestDay(date)) {
      await unmarkRestDay(date);
      return;
    }
    const existingRows = logs[date] || [];
    const hasData = existingRows.some((r) => r.sets.some((s) => s.weight !== "" || s.reps !== ""));
    if (existingRows.length > 0) {
      const confirmed = window.confirm(
        hasData
          ? "Marking this as a rest day will delete the drills and weight/rep data currently logged for this date. Continue?"
          : "Marking this as a rest day will clear the drills currently loaded for this date. Continue?"
      );
      if (!confirmed) return;
      try {
        await Promise.all(existingRows.map((row) => api(`/api/entries/${row.id}`, { method: "DELETE" })));
      } catch (err) {
        setLoadError(err.message);
      }
      setLogs((prev) => ({ ...prev, [date]: [] }));
      setSelectedLogGroup("");
    }
    setRestDays((prev) => [...prev, date]);
    try {
      await api("/api/rest-days", { method: "POST", body: JSON.stringify({ entry_date: date }) });
    } catch (err) {
      setLoadError(err.message);
    }
  }

  async function selectGroupForDay(groupName) {
    const previousGroup = selectedLogGroup;
    if (groupName === previousGroup) return;
    const existingRows = logs[date] || [];
    const hasData = existingRows.some((r) => r.sets.some((s) => s.weight !== "" || s.reps !== ""));

    if (existingRows.length > 0) {
      const confirmed = window.confirm(
        hasData
          ? "Switching the workout day will delete the drills and weight/rep data currently logged for this date. Continue?"
          : "Switching the workout day will clear the drills currently loaded for this date. Continue?"
      );
      if (!confirmed) return;
    }

    setSelectedLogGroup(groupName);
    if (!groupName) return;
    if (isRestDay(date)) unmarkRestDay(date);

    // Delete existing rows in parallel (not one-by-one) to avoid lag
    if (existingRows.length > 0) {
      try {
        await Promise.all(existingRows.map((row) => api(`/api/entries/${row.id}`, { method: "DELETE" })));
      } catch (err) {
        setLoadError(err.message);
      }
    }
    setLogs((prev) => ({ ...prev, [date]: [] }));

    // Create all drills in parallel, then commit as one ordered batch so the
    // row order always matches the Drill Library order, regardless of which
    // network request happens to finish first
    const names = groupDrillNames(groupName);
    try {
      const created = await Promise.all(
        names.map((name) =>
          api("/api/entries", {
            method: "POST",
            body: JSON.stringify({ entry_date: date, drill_name: name }),
          })
        )
      );
      const newRows = created.map(({ entry }) => ({
        id: entry.id,
        name: entry.drill_name,
        sets: entry.sets.map((s) => ({ id: s.id, weight: "", reps: "" })),
      }));
      setLogs((prev) => ({ ...prev, [date]: newRows }));
    } catch (err) {
      setLoadError(err.message);
    }
  }

  async function addManualRow() {
    if (pendingRef.current.has("addManualRow")) return;
    pendingRef.current.add("addManualRow");
    if (isRestDay(date)) unmarkRestDay(date);
    try {
      const { entry } = await api("/api/entries", {
        method: "POST",
        body: JSON.stringify({ entry_date: date, drill_name: "" }),
      });
      setLogs((prev) => ({
        ...prev,
        [date]: [
          ...(prev[date] || []),
          { id: entry.id, name: "", sets: entry.sets.map((s) => ({ id: s.id, weight: "", reps: "" })) },
        ],
      }));
    } catch (err) {
      setLoadError(err.message);
    } finally {
      pendingRef.current.delete("addManualRow");
    }
  }

  function updateRowNameLocal(id, name) {
    setDayRows(dayRows.map((r) => (r.id === id ? { ...r, name } : r)));
  }
  async function commitRowName(id, name) {
    try {
      await api(`/api/entries/${id}`, { method: "PUT", body: JSON.stringify({ drill_name: name }) });
    } catch (err) {
      setLoadError(err.message);
    }
  }

  function updateSetLocal(id, setIdx, field, value) {
    setDayRows(
      dayRows.map((r) =>
        r.id === id ? { ...r, sets: r.sets.map((s, i) => (i === setIdx ? { ...s, [field]: value } : s)) } : r
      )
    );
  }
  async function commitSet(rowId, setIdx) {
    const row = (logs[date] || []).find((r) => r.id === rowId);
    if (!row) return;
    const s = row.sets[setIdx];
    if (!s.id) return;
    const payload = {};
    payload.weight_kg = s.weight === "" ? "" : displayToKg(s.weight, weightUnit);
    payload.reps = s.reps === "" ? "" : parseInt(s.reps, 10);
    try {
      await api(`/api/sets/${s.id}`, { method: "PUT", body: JSON.stringify(payload) });
    } catch (err) {
      setLoadError(err.message);
    }
  }

  async function removeRow(id) {
    setDayRows(dayRows.filter((r) => r.id !== id));
    try {
      await api(`/api/entries/${id}`, { method: "DELETE" });
    } catch (err) {
      setLoadError(err.message);
    }
  }

  async function clearDay() {
    const existingRows = logs[date] || [];
    if (existingRows.length === 0) return;
    const hasData = existingRows.some((r) => r.sets.some((s) => s.weight !== "" || s.reps !== ""));
    const confirmed = window.confirm(
      hasData
        ? "Clear this day's log? This deletes every drill and weight/rep entry logged for this date."
        : "Clear this day's log? This removes the drill rows currently loaded for this date."
    );
    if (!confirmed) return;
    setSelectedLogGroup("");
    setLogs((prev) => ({ ...prev, [date]: [] }));
    try {
      await Promise.all(existingRows.map((row) => api(`/api/entries/${row.id}`, { method: "DELETE" })));
    } catch (err) {
      setLoadError(err.message);
    }
  }

  async function addGroup() {
    const name = newGroupName.trim();
    if (!name || groupsList.some((g) => g.name === name)) return;
    if (pendingRef.current.has("addGroup")) return;
    pendingRef.current.add("addGroup");
    try {
      const { group } = await api("/api/groups", { method: "POST", body: JSON.stringify({ name }) });
      setGroupsList([...groupsList, { ...group, drills: [] }]);
      setNewGroupName("");
    } catch (err) {
      setLoadError(err.message);
    } finally {
      pendingRef.current.delete("addGroup");
    }
  }

  async function removeGroup(id) {
    setGroupsList(groupsList.filter((g) => g.id !== id));
    try {
      await api(`/api/groups/${id}`, { method: "DELETE" });
    } catch (err) {
      setLoadError(err.message);
    }
  }

  async function addDrillToGroup(group) {
    const text = (newDrillDraft[group.name] || "").trim();
    if (!text) return;
    const lockKey = `addDrill-${group.id}`;
    if (pendingRef.current.has(lockKey)) return;
    pendingRef.current.add(lockKey);
    try {
      const { drill } = await api("/api/drills", {
        method: "POST",
        body: JSON.stringify({ group_id: group.id, name: text }),
      });
      setGroupsList((prev) => prev.map((g) => (g.id === group.id ? { ...g, drills: [...g.drills, drill] } : g)));
      setNewDrillDraft((prev) => ({ ...prev, [group.name]: "" }));
    } catch (err) {
      setLoadError(err.message);
    } finally {
      pendingRef.current.delete(lockKey);
    }
  }

  function updateDrillNameLocal(group, drillId, name) {
    setGroupsList(groupsList.map((g) => (g.id === group.id ? { ...g, drills: g.drills.map((d) => (d.id === drillId ? { ...d, name } : d)) } : g)));
  }
  async function commitDrillName(drillId, name) {
    const trimmed = name.trim();
    if (!trimmed) return;
    try {
      await api(`/api/drills/${drillId}`, { method: "PUT", body: JSON.stringify({ name: trimmed }) });
    } catch (err) {
      setLoadError(err.message);
    }
  }

  async function reorderDrills(group, fromIndex, toIndex) {
    if (fromIndex === toIndex) return;
    const drills = [...group.drills];
    const [moved] = drills.splice(fromIndex, 1);
    drills.splice(toIndex, 0, moved);
    setGroupsList(groupsList.map((g) => (g.id === group.id ? { ...g, drills } : g)));
    try {
      await Promise.all(drills.map((d, i) => api(`/api/drills/${d.id}`, { method: "PUT", body: JSON.stringify({ position: i }) })));
    } catch (err) {
      setLoadError(err.message);
    }
  }

  async function removeDrillFromGroup(group, drillId) {
    setGroupsList(groupsList.map((g) => (g.id === group.id ? { ...g, drills: g.drills.filter((d) => d.id !== drillId) } : g)));
    try {
      await api(`/api/drills/${drillId}`, { method: "DELETE" });
    } catch (err) {
      setLoadError(err.message);
    }
  }

  async function removeBodyWeight(d) {
    const next = { ...bodyWeights };
    delete next[d];
    setBodyWeights(next);
    try {
      await api(`/api/body-weights/${d}`, { method: "DELETE" });
    } catch (err) {
      setLoadError(err.message);
    }
  }

  if (loading) {
    return (
      <div style={{ background: "#0A0E1A", minHeight: "100vh", color: "#8B98B5" }} className="flex items-center justify-center text-sm">
        Loading…
      </div>
    );
  }

  return (
    <div style={{ background: "#0A0E1A", minHeight: "100vh", color: "#F5F7FA", fontFamily: "'Inter', ui-sans-serif, system-ui, sans-serif" }}>
      <div className="max-w-5xl mx-auto px-4 py-6">
        {loadError && (
          <div className="mb-4 px-3 py-2 rounded-md text-sm" style={{ background: "#2A1416", border: "1px solid #FF5C5C", color: "#FF5C5C" }}>
            {loadError}
          </div>
        )}

        {/* Header */}
        <div className="flex items-center justify-between mb-6 flex-wrap gap-3">
          <div className="flex items-center gap-2">
            <Dumbbell size={22} color={ACCENT} />
            <h1 className="text-xl font-bold tracking-tight" style={{ letterSpacing: "-0.02em" }}>
              SETLOG
            </h1>
          </div>
          <div className="flex rounded-md overflow-hidden border order-last sm:order-none w-full sm:w-auto" style={{ borderColor: "#232B40" }}>
            <button
              onClick={() => setTab("log")}
              className="flex-1 sm:flex-none justify-center px-2 sm:px-4 py-2 text-sm font-medium flex items-center gap-1.5 transition-colors"
              style={{ background: tab === "log" ? ACCENT : "transparent", color: tab === "log" ? "#FFFFFF" : "#8B98B5" }}
            >
              <ClipboardList size={15} /> Daily Log
            </button>
            <button
              onClick={() => setTab("library")}
              className="flex-1 sm:flex-none justify-center px-2 sm:px-4 py-2 text-sm font-medium flex items-center gap-1.5 transition-colors"
              style={{ background: tab === "library" ? ACCENT : "transparent", color: tab === "library" ? "#FFFFFF" : "#8B98B5" }}
            >
              <Dumbbell size={15} /> <span className="hidden sm:inline">Drill Library</span><span className="sm:hidden">Library</span>
            </button>
            <button
              onClick={() => setTab("dashboard")}
              className="flex-1 sm:flex-none justify-center px-2 sm:px-4 py-2 text-sm font-medium flex items-center gap-1.5 transition-colors"
              style={{ background: tab === "dashboard" ? ACCENT : "transparent", color: tab === "dashboard" ? "#FFFFFF" : "#8B98B5" }}
            >
              <LayoutDashboard size={15} /> Dashboard
            </button>
          </div>
          <div className="flex rounded-md overflow-hidden border" style={{ borderColor: "#232B40" }}>
            {["kg", "lbs"].map((u) => (
              <button
                key={u}
                onClick={() => handleUnitChange(u)}
                className="px-3 py-2 text-sm font-medium transition-colors"
                style={{ background: weightUnit === u ? STEEL : "transparent", color: weightUnit === u ? "#F5F7FA" : "#8B98B5" }}
              >
                {u}
              </button>
            ))}
          </div>
          <button
            onClick={exportAllCSV}
            className="px-3 py-2 rounded-md text-sm font-medium flex items-center gap-1.5"
            style={{ border: "1px solid #232B40", color: "#8B98B5" }}
            title="Export workouts and body weight as CSV"
          >
            <Download size={14} /> <span className="hidden sm:inline">Export CSV</span><span className="sm:hidden">CSV</span>
          </button>
        </div>

        {tab === "library" && (
          <div>
            <div className="flex items-center gap-2 mb-4">
              <input
                value={newGroupName}
                onChange={(e) => setNewGroupName(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && addGroup()}
                placeholder="New group name (e.g. Core Day)"
                className="flex-1 px-3 py-2 rounded-md text-sm outline-none"
                style={{ background: "#121826", border: "1px solid #232B40", color: "#F5F7FA" }}
              />
              <button onClick={addGroup} className="px-3 py-2 rounded-md text-sm font-medium flex items-center gap-1" style={{ background: ACCENT, color: "#FFFFFF" }}>
                <Plus size={15} /> Add Group
              </button>
            </div>

            <div className="grid gap-4" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))" }}>
              {groupsList.map((group) => (
                <div key={group.id} className="rounded-lg p-4" style={{ background: "#121826", border: "1px solid #232B40" }}>
                  <div className="flex items-center justify-between mb-3">
                    <h3 className="font-semibold text-sm" style={{ color: ACCENT }}>
                      {group.name}
                    </h3>
                    <button onClick={() => removeGroup(group.id)} style={{ color: "#5C6B8A" }}>
                      <Trash2 size={14} />
                    </button>
                  </div>
                  <div className="space-y-1.5 mb-3">
                    {group.drills.length === 0 && (
                      <p className="text-xs" style={{ color: "#5C6B8A" }}>
                        No drills yet.
                      </p>
                    )}
                    {group.drills.map((d, di) => (
                      <div
                        key={d.id}
                        draggable
                        onDragStart={() => setDragInfo({ groupId: group.id, index: di })}
                        onDragOver={(e) => {
                          e.preventDefault();
                          if (dragInfo && dragInfo.groupId === group.id) setDragOverIndex(di);
                        }}
                        onDragLeave={() => setDragOverIndex((prev) => (prev === di ? null : prev))}
                        onDrop={(e) => {
                          e.preventDefault();
                          if (dragInfo && dragInfo.groupId === group.id) {
                            reorderDrills(group, dragInfo.index, di);
                          }
                          setDragInfo(null);
                          setDragOverIndex(null);
                        }}
                        onDragEnd={() => {
                          setDragInfo(null);
                          setDragOverIndex(null);
                        }}
                        className="flex items-center justify-between text-sm px-2 py-1.5 rounded gap-1"
                        style={{
                          background: "#0A0E1A",
                          outline: dragOverIndex === di && dragInfo && dragInfo.groupId === group.id ? `1px dashed ${ACCENT}` : "none",
                          opacity: dragInfo && dragInfo.groupId === group.id && dragInfo.index === di ? 0.4 : 1,
                        }}
                      >
                        <span style={{ color: "#5C6B8A", cursor: "grab" }}>
                          <GripVertical size={14} />
                        </span>
                        <input
                          value={d.name}
                          onChange={(e) => updateDrillNameLocal(group, d.id, e.target.value)}
                          onBlur={(e) => commitDrillName(d.id, e.target.value)}
                          className="flex-1 bg-transparent outline-none text-sm"
                          style={{ color: "#F5F7FA" }}
                        />
                        <button onClick={() => removeDrillFromGroup(group, d.id)} style={{ color: "#5C6B8A" }}>
                          <X size={13} />
                        </button>
                      </div>
                    ))}
                  </div>
                  <div className="flex gap-1.5">
                    <input
                      value={newDrillDraft[group.name] || ""}
                      onChange={(e) => setNewDrillDraft({ ...newDrillDraft, [group.name]: e.target.value })}
                      onKeyDown={(e) => e.key === "Enter" && addDrillToGroup(group)}
                      placeholder="Add drill"
                      className="flex-1 px-2 py-1.5 rounded text-xs outline-none"
                      style={{ background: "#0A0E1A", border: "1px solid #232B40", color: "#F5F7FA" }}
                    />
                    <button onClick={() => addDrillToGroup(group)} className="px-2 py-1.5 rounded text-xs font-medium" style={{ background: "#232B40", color: ACCENT }}>
                      <Plus size={13} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {tab === "log" && (
          <div>
            <div className="flex flex-wrap items-center gap-2 mb-4">
              <input
                type="date"
                value={date}
                onChange={(e) => {
                  setDate(e.target.value);
                  setSelectedLogGroup("");
                }}
                className="px-3 py-2 rounded-md text-sm outline-none w-full sm:w-auto"
                style={{ background: "#121826", border: "1px solid #232B40", color: "#F5F7FA" }}
              />
              <div className="h-5 w-px hidden sm:block" style={{ background: "#232B40" }} />
              <label className="text-xs w-full sm:w-auto" style={{ color: "#5C6B8A" }}>
                Workout day:
              </label>
              <select
                value={selectedLogGroup}
                onChange={(e) => selectGroupForDay(e.target.value)}
                disabled={isLocked(date)}
                className="px-3 py-2 rounded-md text-sm outline-none w-full sm:w-auto"
                style={{ background: "#121826", border: `1px solid ${STEEL}`, color: "#F5F7FA", minWidth: "160px", opacity: isLocked(date) ? 0.5 : 1 }}
              >
                <option value="">Select group…</option>
                {groupsList.map((g) => (
                  <option key={g.id} value={g.name}>
                    {g.name}
                  </option>
                ))}
              </select>
              {selectedLogGroup && !isLocked(date) && (
                <span className="text-xs hidden sm:inline" style={{ color: "#5C6B8A" }}>
                  (loading a different group replaces this day's drills)
                </span>
              )}
              {isLocked(date) && (
                <span className="text-xs font-medium flex items-center gap-1" style={{ color: GOLD }}>
                  <Lock size={12} /> Locked
                </span>
              )}
              {!isLocked(date) && (
                <button
                  onClick={toggleRestDay}
                  className="px-3 py-1.5 rounded-md text-xs font-medium flex items-center justify-center gap-1 flex-1 basis-5/12 sm:basis-auto sm:flex-none sm:ml-auto"
                  style={{
                    background: isRestDay(date) ? "#3A2F0C" : "transparent",
                    border: `1px solid ${isRestDay(date) ? "#F0D98A" : "#232B40"}`,
                    color: isRestDay(date) ? "#F0D98A" : "#8B98B5",
                  }}
                >
                  <Moon size={13} /> {isRestDay(date) ? "Rest Day" : "Mark as Rest Day"}
                </button>
              )}
              {!isRestDay(date) && !isLocked(date) && (
                <button onClick={addManualRow} className="px-3 py-1.5 rounded-md text-xs font-medium flex items-center justify-center gap-1 flex-1 basis-5/12 sm:basis-auto sm:flex-none" style={{ background: ACCENT, color: "#FFFFFF" }}>
                  <Plus size={13} /> Add Drill Row
                </button>
              )}
              {!isRestDay(date) && !isLocked(date) && dayRows.length > 0 && (
                <button onClick={clearDay} className="px-3 py-1.5 rounded-md text-xs font-medium flex items-center justify-center gap-1 flex-1 basis-5/12 sm:basis-auto sm:flex-none" style={{ border: "1px solid #232B40", color: "#5C6B8A" }}>
                  <Trash2 size={13} /> Clear Day
                </button>
              )}
              {!isRestDay(date) &&
                (isLocked(date) ? (
                  <button onClick={unlockDay} className="px-3 py-1.5 rounded-md text-xs font-medium flex items-center justify-center gap-1 flex-1 basis-5/12 sm:basis-auto sm:flex-none" style={{ border: `1px solid ${GOLD}`, color: GOLD }}>
                    <Edit3 size={13} /> Edit
                  </button>
                ) : (
                  <button onClick={lockDay} className="px-3 py-1.5 rounded-md text-xs font-medium flex items-center justify-center gap-1 flex-1 basis-5/12 sm:basis-auto sm:flex-none" style={{ background: GOLD, color: "#0A0E1A" }}>
                    <CheckCircle size={13} /> Workout Completed
                  </button>
                ))}
            </div>

            {showMondayWeightPrompt && (
              <div className="rounded-lg p-3 mb-4 flex flex-wrap items-center gap-3" style={{ background: "#3A2F0C", border: "1px solid #F0D98A" }}>
                <Moon size={16} color="#F0D98A" />
                <div className="flex-1" style={{ minWidth: "180px" }}>
                  <p className="text-xs font-semibold" style={{ color: "#F0D98A" }}>
                    It's Monday — log this week's body weight
                  </p>
                  <p className="text-xs" style={{ color: "#D9C68A" }}>
                    No entry yet for {date}.
                  </p>
                </div>
                <input
                  value={bodyWeights[date] || ""}
                  onChange={(e) => updateDailyWeightLocal(e.target.value)}
                  onBlur={commitDailyWeight}
                  onKeyDown={(e) => e.key === "Enter" && commitDailyWeight()}
                  inputMode="decimal"
                  placeholder={weightUnit}
                  className="w-16 px-2 py-1.5 rounded text-sm outline-none tabular-nums text-center"
                  style={{ background: "#0A0E1A", border: "1px solid #F0D98A", color: "#F5F7FA" }}
                />
                <button onClick={commitDailyWeight} className="px-3 py-1.5 rounded-md text-xs font-medium" style={{ background: "#F0D98A", color: "#0A0E1A" }}>
                  Save
                </button>
              </div>
            )}

            <div className="rounded-lg p-3 mb-4 flex flex-wrap items-center gap-3" style={{ background: "#121826", border: "1px solid #232B40" }}>
              <span className="text-xs flex items-center gap-1.5" style={{ color: "#8B98B5" }}>
                <Scale size={13} /> Body weight for this date
              </span>
              <input
                value={bodyWeights[date] || ""}
                onChange={(e) => updateDailyWeightLocal(e.target.value)}
                onBlur={commitDailyWeight}
                onKeyDown={(e) => e.key === "Enter" && commitDailyWeight()}
                inputMode="decimal"
                placeholder={weightUnit === "kg" ? "e.g. 78.5" : "e.g. 173"}
                className="w-24 px-2.5 py-1.5 rounded-md text-sm outline-none tabular-nums"
                style={{ background: "#0A0E1A", border: "1px solid #232B40", color: "#F5F7FA" }}
              />
              <span className="text-xs" style={{ color: "#5C6B8A" }}>
                {weightUnit}
              </span>
            </div>

            {isRestDay(date) ? (
              <div className="rounded-lg p-8 text-center" style={{ border: "1px dashed #3A2F0C", background: "#121826" }}>
                <Moon size={22} color="#F0D98A" style={{ margin: "0 auto 8px" }} />
                <p className="text-sm font-medium" style={{ color: "#F0D98A" }}>
                  Rest day
                </p>
                <p className="text-xs mt-1" style={{ color: "#5C6B8A" }}>
                  Toggle off "Rest Day" above to log a workout for this date instead.
                </p>
              </div>
            ) : (
            <>
            <div className="hidden sm:block rounded-lg overflow-hidden" style={{ border: isLocked(date) ? `1px solid ${GOLD}` : "1px solid #232B40" }}>
              <table className="w-full text-sm border-collapse">
                <thead>
                  <tr style={{ background: "#121826" }}>
                    <th rowSpan={2} className="text-left px-3 py-2 font-medium align-bottom" style={{ color: "#8B98B5", borderRight: "1px solid #232B40", minWidth: "200px" }}>
                      Drill
                    </th>
                    {[1, 2, 3, 4].map((n) => (
                      <th key={n} colSpan={2} className="text-center px-2 py-2 font-medium" style={{ color: ACCENT, borderLeft: "1px solid #232B40" }}>
                        Set {n}
                      </th>
                    ))}
                    <th rowSpan={2} className="w-16" />
                  </tr>
                  <tr style={{ background: "#121826" }}>
                    {[0, 1, 2, 3].map((n) => (
                      <React.Fragment key={n}>
                        <th className="text-center px-2 py-1 text-xs font-normal" style={{ color: "#5C6B8A", borderLeft: "1px solid #232B40" }}>
                          Weight ({weightUnit})
                        </th>
                        <th className="text-center px-2 py-1 text-xs font-normal" style={{ color: "#5C6B8A" }}>
                          Reps
                        </th>
                      </React.Fragment>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {dayRows.length === 0 && (
                    <tr>
                      <td colSpan={10} className="text-center py-8 text-sm" style={{ color: "#5C6B8A" }}>
                        No drills logged for this day. Load a group or add a drill row.
                      </td>
                    </tr>
                  )}
                  {dayRows.map((row, ri) => (
                    <tr key={row.id} style={{ background: ri % 2 === 0 ? "#0D1220" : "#0A0E1A", opacity: row.skipped ? 0.55 : 1 }}>
                      <td className="px-3 py-1.5" style={{ borderRight: "1px solid #232B40" }}>
                        <input
                          value={row.name}
                          onChange={(e) => updateRowNameLocal(row.id, e.target.value)}
                          onBlur={(e) => commitRowName(row.id, e.target.value)}
                          placeholder="Drill name"
                          disabled={isLocked(date)}
                          className="w-full bg-transparent outline-none text-sm"
                          style={{ color: "#F5F7FA", textDecoration: row.skipped ? "line-through" : "none" }}
                        />
                        {row.skipped && (
                          <span className="text-xs font-semibold" style={{ color: "#FF5C5C" }}>
                            Skipped
                          </span>
                        )}
                      </td>
                      {row.sets.map((s, si) => (
                        <React.Fragment key={si}>
                          <td className="px-1.5 py-1.5" style={{ borderLeft: "1px solid #232B40" }}>
                            <input
                              value={s.weight}
                              onChange={(e) => updateSetLocal(row.id, si, "weight", e.target.value)}
                              onBlur={() => commitSet(row.id, si)}
                              placeholder={weightUnit}
                              inputMode="decimal"
                              disabled={isLocked(date) || row.skipped}
                              className="w-14 text-center bg-transparent outline-none text-sm tabular-nums"
                              style={{ color: "#F5F7FA" }}
                            />
                          </td>
                          <td className="px-1.5 py-1.5">
                            <input
                              value={s.reps}
                              onChange={(e) => updateSetLocal(row.id, si, "reps", e.target.value)}
                              onBlur={() => commitSet(row.id, si)}
                              placeholder="#"
                              inputMode="numeric"
                              disabled={isLocked(date) || row.skipped}
                              className="w-12 text-center bg-transparent outline-none text-sm tabular-nums"
                              style={{ color: "#F5F7FA" }}
                            />
                          </td>
                        </React.Fragment>
                      ))}
                      <td className="text-center whitespace-nowrap px-1">
                        {!isLocked(date) && (
                          <>
                            <button
                              onClick={() => toggleSkip(row)}
                              title={row.skipped ? "Undo skip" : "Skip this drill"}
                              className="text-xs px-1.5 py-0.5 rounded mr-1"
                              style={{ border: `1px solid ${row.skipped ? "#FF5C5C" : "#232B40"}`, color: row.skipped ? "#FF5C5C" : "#8B98B5" }}
                            >
                              {row.skipped ? "Undo" : "Skip"}
                            </button>
                            <button onClick={() => removeRow(row.id)} style={{ color: "#5C6B8A" }}>
                              <X size={14} />
                            </button>
                          </>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="sm:hidden space-y-2">
              {dayRows.length === 0 && (
                <p className="text-center py-8 text-sm" style={{ color: "#5C6B8A" }}>
                  No drills logged for this day. Load a group or add a drill row.
                </p>
              )}
              {dayRows.map((row) => (
                <div key={row.id} className="rounded-lg p-3" style={{ background: "#121826", border: `1px solid ${isLocked(date) ? GOLD : "#232B40"}`, opacity: row.skipped ? 0.6 : 1 }}>
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <div className="flex-1 min-w-0">
                      <input
                        value={row.name}
                        onChange={(e) => updateRowNameLocal(row.id, e.target.value)}
                        onBlur={(e) => commitRowName(row.id, e.target.value)}
                        placeholder="Drill name"
                        disabled={isLocked(date)}
                        className="w-full bg-transparent outline-none text-sm font-medium"
                        style={{ color: "#F5F7FA", textDecoration: row.skipped ? "line-through" : "none" }}
                      />
                      {row.skipped && (
                        <span className="text-xs font-semibold" style={{ color: "#FF5C5C" }}>
                          Skipped
                        </span>
                      )}
                    </div>
                    {!isLocked(date) && (
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          onClick={() => toggleSkip(row)}
                          className="text-xs px-2 py-1 rounded"
                          style={{ border: `1px solid ${row.skipped ? "#FF5C5C" : "#232B40"}`, color: row.skipped ? "#FF5C5C" : "#8B98B5" }}
                        >
                          {row.skipped ? "Undo" : "Skip"}
                        </button>
                        <button onClick={() => removeRow(row.id)} style={{ color: "#5C6B8A", padding: "4px" }} aria-label="Remove drill">
                          <X size={16} />
                        </button>
                      </div>
                    )}
                  </div>
                  {!row.skipped && (
                    <>
                      <div className="grid text-center mb-1" style={{ gridTemplateColumns: "48px 1fr 1fr", gap: "6px", color: "#5C6B8A", fontSize: "10px" }}>
                        <span />
                        <span>Weight ({weightUnit})</span>
                        <span>Reps</span>
                      </div>
                      {row.sets.map((st, si) => (
                        <div key={si} className="grid items-center mb-1.5" style={{ gridTemplateColumns: "48px 1fr 1fr", gap: "6px" }}>
                          <div className="text-center text-xs font-semibold rounded py-2" style={{ background: SET_TINTS[si].bg, color: SET_TINTS[si].text }}>
                            Set {si + 1}
                          </div>
                          <input
                            value={st.weight}
                            onChange={(e) => updateSetLocal(row.id, si, "weight", e.target.value)}
                            onBlur={() => commitSet(row.id, si)}
                            placeholder={weightUnit}
                            inputMode="decimal"
                            disabled={isLocked(date)}
                            className="w-full text-center rounded-md outline-none tabular-nums"
                            style={{ background: "#0A0E1A", border: "1px solid #232B40", color: "#F5F7FA", padding: "10px 4px", fontSize: "16px" }}
                          />
                          <input
                            value={st.reps}
                            onChange={(e) => updateSetLocal(row.id, si, "reps", e.target.value)}
                            onBlur={() => commitSet(row.id, si)}
                            placeholder="#"
                            inputMode="numeric"
                            disabled={isLocked(date)}
                            className="w-full text-center rounded-md outline-none tabular-nums"
                            style={{ background: "#0A0E1A", border: "1px solid #232B40", color: "#F5F7FA", padding: "10px 4px", fontSize: "16px" }}
                          />
                        </div>
                      ))}
                    </>
                  )}
                </div>
              ))}
            </div>
            </>
            )}
          </div>
        )}

        {tab === "dashboard" && (
          <div className="space-y-6">
            {/* Monthly Stats / Progress card */}
            <div className="rounded-lg p-4" style={{ background: "#121826", border: "1px solid #232B40" }}>
              <div className="flex rounded-md overflow-hidden border mb-4" style={{ borderColor: "#232B40", width: "fit-content" }}>
                <button
                  onClick={() => setDashboardView("monthly")}
                  className="px-4 py-2 text-sm font-medium flex items-center gap-1.5 transition-colors"
                  style={{ background: dashboardView === "monthly" ? ACCENT : "transparent", color: dashboardView === "monthly" ? "#FFFFFF" : "#8B98B5" }}
                >
                  <ClipboardList size={15} /> Monthly Stats
                </button>
                <button
                  onClick={() => setDashboardView("progress")}
                  className="px-4 py-2 text-sm font-medium flex items-center gap-1.5 transition-colors"
                  style={{ background: dashboardView === "progress" ? ACCENT : "transparent", color: dashboardView === "progress" ? "#FFFFFF" : "#8B98B5" }}
                >
                  <TrendingUp size={15} /> Progress
                </button>
                <button
                  onClick={() => setDashboardView("weight")}
                  className="px-4 py-2 text-sm font-medium flex items-center gap-1.5 transition-colors"
                  style={{ background: dashboardView === "weight" ? ACCENT : "transparent", color: dashboardView === "weight" ? "#FFFFFF" : "#8B98B5" }}
                >
                  <Scale size={15} /> Body Weight
                </button>
              </div>

              {dashboardView === "monthly" && (
                <>
                  <div className="flex flex-wrap items-center gap-3 mb-4">
                    <button
                      onClick={() => setDashMonth(shiftMonth(dashMonth, -1))}
                      className="w-7 h-7 rounded-md flex items-center justify-center text-sm"
                      style={{ border: "1px solid #232B40", color: "#8B98B5" }}
                    >
                      ‹
                    </button>
                    <span className="text-sm font-semibold" style={{ color: "#F5F7FA" }}>
                      {monthLabel(dashMonth)}
                    </span>
                    <button
                      onClick={() => setDashMonth(shiftMonth(dashMonth, 1))}
                      className="w-7 h-7 rounded-md flex items-center justify-center text-sm"
                      style={{ border: "1px solid #232B40", color: "#8B98B5" }}
                    >
                      ›
                    </button>
                    <div className="ml-auto">
                      <select
                        value={dashGroup}
                        onChange={(e) => setDashGroup(e.target.value)}
                        className="px-3 py-2 rounded-md text-sm outline-none"
                        style={{ background: "#0A0E1A", border: "1px solid #232B40", color: "#F5F7FA", minWidth: "160px" }}
                      >
                        <option value="">Select workout day</option>
                        {groupsList.map((g) => (
                          <option key={g.id} value={g.name}>
                            {g.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="mb-5 flex items-center gap-6">
                    <div>
                      <p className="text-xs mb-1" style={{ color: "#5C6B8A" }}>
                        Days worked out
                      </p>
                      <p className="text-2xl font-bold tabular-nums" style={{ color: "#F5F7FA" }}>
                        {workoutDaysInMonth}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs mb-1" style={{ color: "#5C6B8A" }}>
                        Weeks with data this month
                      </p>
                      <p className="text-2xl font-bold tabular-nums">{monthWeeks.length}</p>
                    </div>
                  </div>

                  {/* Calendar */}
                  <div className="grid mb-5" style={{ gridTemplateColumns: "repeat(7, 1fr)", border: "1px solid #232B40", borderRight: "none", borderBottom: "none" }}>
                    {["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"].map((d) => (
                      <div key={d} className="text-center py-1.5" style={{ fontSize: "10px", color: "#5C6B8A", borderRight: "1px solid #232B40", borderBottom: "1px solid #232B40" }}>
                        {d}
                      </div>
                    ))}
                    {calendarDays.map((day) => {
                      const rows = logs[day.dateStr] || [];
                      const rest = isRestDay(day.dateStr);
                      const label = rest ? "Rest" : groupLabelForDate(rows, groupsList);
                      const weightForDay = bodyWeights[day.dateStr];
                      const clickable = rows.length > 0 || rest;
                      return (
                        <div
                          key={day.dateStr}
                          onClick={clickable ? () => setCalendarPopupDate(day.dateStr) : undefined}
                          className="p-1.5"
                          style={{
                            minHeight: "56px",
                            borderRight: "1px solid #232B40",
                            borderBottom: "1px solid #232B40",
                            opacity: day.inMonth ? 1 : 0.3,
                            cursor: clickable ? "pointer" : "default",
                          }}
                        >
                          <div className="text-xs mb-1" style={{ color: "#F5F7FA" }}>
                            {day.dayNum}
                          </div>
                          {label && (
                            <div
                              className="text-center"
                              style={{
                                fontSize: "10px",
                                fontWeight: 600,
                                padding: "2px 4px",
                                borderRadius: "4px",
                                background: rest ? "#232B40" : label === "Custom" ? "#3A2F0C" : "#0C2A5C",
                                color: rest ? "#8B98B5" : label === "Custom" ? "#F0D98A" : "#B5D4F4",
                              }}
                            >
                              {label}
                            </div>
                          )}
                          {weightForDay && (
                            <div className="text-center mt-0.5" style={{ fontSize: "9px", color: "#8B98B5" }}>
                              {weightForDay} {weightUnit}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  {!dashGroup && (
                    <p className="text-sm" style={{ color: "#5C6B8A" }}>
                      Select a workout day above to see week-to-week progress for {monthLabel(dashMonth)}.
                    </p>
                  )}

                  {dashGroup && chartData.length > 0 && (
                    <div className="mb-5 rounded-lg p-3" style={{ background: "#0A0E1A", border: "1px solid #232B40" }}>
                      <ResponsiveContainer width="100%" height={220}>
                        <LineChart data={chartData} margin={{ top: 10, right: 20, left: 0, bottom: 0 }}>
                          <CartesianGrid stroke="#232B40" strokeDasharray="3 3" vertical={false} />
                          <XAxis dataKey="week" tick={{ fill: "#8B98B5", fontSize: 12 }} axisLine={{ stroke: "#232B40" }} tickLine={false} />
                          <YAxis domain={["auto", "auto"]} tick={{ fill: "#8B98B5", fontSize: 12 }} axisLine={{ stroke: "#232B40" }} tickLine={false} width={40} />
                          <Tooltip formatter={(v) => [v, "Index"]} contentStyle={{ background: "#121826", border: "1px solid #232B40", borderRadius: 6, fontSize: 13 }} labelStyle={{ color: "#8B98B5" }} itemStyle={{ color: GOLD }} />
                          <Line type="monotone" dataKey="score" stroke={GOLD} strokeWidth={2} dot={{ fill: GOLD, r: 4 }} activeDot={{ r: 6 }} />
                        </LineChart>
                      </ResponsiveContainer>
                    </div>
                  )}

                  {dashGroup && (
                    <div className="rounded-lg overflow-hidden" style={{ border: "1px solid #232B40" }}>
                      <table className="w-full text-sm border-collapse">
                        <thead>
                          <tr style={{ background: "#0A0E1A" }}>
                            <th className="text-left px-3 py-2 font-medium" style={{ color: "#8B98B5", borderRight: "1px solid #232B40" }}>
                              Week
                            </th>
                            <th className="text-center px-3 py-2 font-medium" style={{ color: "#8B98B5", borderRight: "1px solid #232B40" }}>
                              {dashGroup} index (first week = 100)
                            </th>
                            <th className="text-center px-3 py-2 font-medium" style={{ color: "#8B98B5" }}>
                              Week-over-week
                            </th>
                            <th className="text-center px-3 py-2 font-medium" style={{ color: "#8B98B5", borderLeft: "1px solid #232B40" }}>
                              Done / skipped
                            </th>
                          </tr>
                        </thead>
                        <tbody>
                          {weekProgression.length === 0 && (
                            <tr>
                              <td colSpan={4} className="text-center py-6 text-sm" style={{ color: "#5C6B8A" }}>
                                No weeks with data in this month.
                              </td>
                            </tr>
                          )}
                          {weekProgression.map((wp, i) => (
                            <tr key={wp.week.key} style={{ background: i % 2 === 0 ? "#0D1220" : "#0A0E1A" }}>
                              <td className="px-3 py-2" style={{ borderRight: "1px solid #232B40" }}>
                                {wp.week.label}
                              </td>
                              <td className="text-center px-3 py-2 tabular-nums" style={{ borderRight: "1px solid #232B40" }}>
                                {wp.index !== null ? wp.index.toFixed(1) : <span style={{ color: "#5C6B8A" }}>No data</span>}
                              </td>
                              <td className="text-center px-3 py-2 font-semibold tabular-nums">
                                {wp.pct === null ? (
                                  <span style={{ color: "#5C6B8A" }}>—</span>
                                ) : (
                                  <span style={{ color: wp.pct >= 0 ? GOLD : "#FF5C5C" }}>
                                    {wp.pct >= 0 ? "+" : ""}
                                    {wp.pct.toFixed(1)}%
                                  </span>
                                )}
                              </td>
                              <td className="text-center px-3 py-2 tabular-nums" style={{ borderLeft: "1px solid #232B40", color: "#8B98B5" }}>
                                {wp.hasData ? (
                                  <>
                                    {wp.done} / <span style={{ color: wp.skipped > 0 ? "#FF5C5C" : "#8B98B5" }}>{wp.skipped}</span>
                                  </>
                                ) : (
                                  "—"
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </>
              )}

              {dashboardView === "weight" && (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                    <div className="flex rounded-md overflow-hidden border" style={{ borderColor: "#232B40" }}>
                      <button
                        onClick={() => setBodyWeightView("monthly")}
                        className="px-3 py-1.5 text-xs font-medium transition-colors"
                        style={{ background: bodyWeightView === "monthly" ? ACCENT : "transparent", color: bodyWeightView === "monthly" ? "#FFFFFF" : "#8B98B5" }}
                      >
                        Monthly
                      </button>
                      <button
                        onClick={() => setBodyWeightView("all")}
                        className="px-3 py-1.5 text-xs font-medium transition-colors"
                        style={{ background: bodyWeightView === "all" ? ACCENT : "transparent", color: bodyWeightView === "all" ? "#FFFFFF" : "#8B98B5" }}
                      >
                        All time
                      </button>
                    </div>
                    {bodyWeightView === "monthly" && weightMonthsList.length > 0 && (
                      <select value={activeWeightMonth} onChange={(e) => setWeightMonth(e.target.value)} className="px-2.5 py-1.5 rounded-md text-sm outline-none" style={{ background: "#0A0E1A", border: "1px solid #232B40", color: "#F5F7FA", minWidth: "160px" }}>
                        {weightMonthsList.map((m) => (
                          <option key={m} value={m}>
                            {monthLabel(m)}
                          </option>
                        ))}
                      </select>
                    )}
                  </div>

                  {weightChartData.length === 0 ? (
                    <p className="text-xs" style={{ color: "#5C6B8A" }}>
                      No weight entries yet. Add one from the Daily Log tab.
                    </p>
                  ) : (
                    <>
                      <div className="mb-4 rounded-lg p-3" style={{ background: "#0A0E1A", border: "1px solid #232B40" }}>
                        <ResponsiveContainer width="100%" height={240}>
                          <LineChart data={weightChartData} margin={{ top: 10, right: 20, left: 0, bottom: 0 }}>
                            <CartesianGrid stroke="#232B40" strokeDasharray="3 3" vertical={false} />
                            <XAxis dataKey="date" tick={{ fill: "#8B98B5", fontSize: 12 }} axisLine={{ stroke: "#232B40" }} tickLine={false} minTickGap={24} />
                            <YAxis domain={["dataMin - 1", "dataMax + 1"]} tickFormatter={(v) => Math.round(v * 10) / 10} tick={{ fill: "#8B98B5", fontSize: 12 }} axisLine={{ stroke: "#232B40" }} tickLine={false} width={44} />
                            <Tooltip formatter={(v) => [`${v} ${weightUnit}`, "Weight"]} contentStyle={{ background: "#121826", border: "1px solid #232B40", borderRadius: 6, fontSize: 13 }} labelStyle={{ color: "#8B98B5" }} itemStyle={{ color: GOLD }} />
                            <Line type="monotone" dataKey="weight" stroke={GOLD} strokeWidth={2} dot={{ fill: GOLD, r: 3 }} activeDot={{ r: 6 }} />
                          </LineChart>
                        </ResponsiveContainer>
                      </div>

                      <div className="grid grid-cols-3 gap-3 mb-4">
                        <div className="rounded-lg p-3" style={{ background: "#0A0E1A", border: "1px solid #232B40" }}>
                          <p className="text-xs" style={{ color: "#5C6B8A" }}>Start ({weightChartDates[0]})</p>
                          <p className="text-lg font-bold tabular-nums">{wcFirst} {weightUnit}</p>
                        </div>
                        <div className="rounded-lg p-3" style={{ background: "#0A0E1A", border: "1px solid #232B40" }}>
                          <p className="text-xs" style={{ color: "#5C6B8A" }}>Latest ({weightChartDates[weightChartDates.length - 1]})</p>
                          <p className="text-lg font-bold tabular-nums">{wcLast} {weightUnit}</p>
                        </div>
                        <div className="rounded-lg p-3" style={{ background: "#0A0E1A", border: "1px solid #232B40" }}>
                          <p className="text-xs" style={{ color: "#5C6B8A" }}>Change</p>
                          <p className="text-lg font-bold tabular-nums" style={{ color: wcDelta > 0 ? "#FFC24B" : wcDelta < 0 ? STEEL : "#F5F7FA" }}>
                            {wcDelta > 0 ? "+" : ""}{(Math.round(wcDelta * 10) / 10)} {weightUnit}
                            {wcPct !== null && <span className="text-xs font-normal ml-1">({wcPct >= 0 ? "+" : ""}{wcPct.toFixed(1)}%)</span>}
                          </p>
                        </div>
                      </div>

                      <div className="space-y-1 max-h-52 overflow-y-auto">
                        {weightChartDates.slice().reverse().map((d) => (
                          <div key={d} className="flex items-center justify-between text-sm px-2 py-1.5 rounded" style={{ background: "#0A0E1A" }}>
                            <span style={{ color: "#8B98B5" }}>{d}</span>
                            <div className="flex items-center gap-2">
                              <span className="tabular-nums">{bodyWeights[d]} {weightUnit}</span>
                              <button onClick={() => removeBodyWeight(d)} style={{ color: "#5C6B8A" }}>
                                <X size={13} />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    </>
                  )}
                </>
              )}

              {dashboardView === "progress" && (
                <>
                  <div className="flex flex-wrap items-end gap-3 mb-5">
                    <div>
                      <label className="block text-xs mb-1" style={{ color: "#5C6B8A" }}>
                        Workout day
                      </label>
                      <select value={progGroup} onChange={(e) => setProgGroup(e.target.value)} className="px-3 py-2 rounded-md text-sm outline-none" style={{ background: "#0A0E1A", border: "1px solid #232B40", color: "#F5F7FA", minWidth: "160px" }}>
                        <option value="">Select group</option>
                        {groupsList.map((g) => (
                          <option key={g.id} value={g.name}>
                            {g.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs mb-1" style={{ color: "#5C6B8A" }}>
                        Start week
                      </label>
                      <select value={progStartWeek} onChange={(e) => setProgStartWeek(e.target.value)} className="px-3 py-2 rounded-md text-sm outline-none" style={{ background: "#0A0E1A", border: "1px solid #232B40", color: "#F5F7FA", minWidth: "170px" }}>
                        <option value="">Select week</option>
                        {weeksList.map((w) => (
                          <option key={w.key} value={w.key}>
                            {w.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <ArrowRight size={16} color="#5C6B8A" style={{ marginBottom: "10px" }} />
                    <div>
                      <label className="block text-xs mb-1" style={{ color: "#5C6B8A" }}>
                        End week
                      </label>
                      <select value={progEndWeek} onChange={(e) => setProgEndWeek(e.target.value)} className="px-3 py-2 rounded-md text-sm outline-none" style={{ background: "#0A0E1A", border: "1px solid #232B40", color: "#F5F7FA", minWidth: "170px" }}>
                        <option value="">Select week</option>
                        {weeksList.map((w) => (
                          <option key={w.key} value={w.key}>
                            {w.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {weeksList.length === 0 && (
                    <p className="text-sm" style={{ color: "#5C6B8A" }}>
                      No logged data yet. Fill in weight and reps on the Daily Log tab first.
                    </p>
                  )}
                  {weeksList.length > 0 && (!progGroup || !progStartWeek || !progEndWeek) && (
                    <p className="text-sm" style={{ color: "#5C6B8A" }}>
                      Select a workout day, start week, and end week to compare.
                    </p>
                  )}

                  {progGroup && startWeekObj && endWeekObj && (
                    <>
                      <div className="rounded-lg p-5 mb-3 flex items-center justify-between gap-4" style={{ background: "#0A0E1A", border: "1px solid #232B40" }}>
                        <div>
                          <p className="text-xs mb-1" style={{ color: "#5C6B8A" }}>
                            {progGroup} · {startWeekObj.label} → {endWeekObj.label}
                          </p>
                          <p className="text-xs" style={{ color: "#5C6B8A" }}>
                            Strength on repeated drills (avg of per-drill e1RM change) − {SKIP_PENALTY} point per extra skipped drill
                          </p>
                        </div>
                        <div className="text-right">
                          {overallPct === null ? (
                            <span className="text-sm" style={{ color: "#5C6B8A" }}>
                              Not enough data
                            </span>
                          ) : (
                            <span className="text-3xl font-bold tabular-nums" style={{ color: overallPct >= 0 ? GOLD : "#FF5C5C" }}>
                              {overallPct >= 0 ? "+" : ""}
                              {overallPct.toFixed(1)}%
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="grid grid-cols-3 gap-3 mb-5">
                        <div className="rounded-lg p-3" style={{ background: "#0A0E1A", border: "1px solid #232B40" }}>
                          <p className="text-xs" style={{ color: "#5C6B8A" }}>Strength change</p>
                          <p className="text-lg font-bold tabular-nums" style={{ color: progCmp.strengthPct === null ? "#5C6B8A" : progCmp.strengthPct >= 0 ? GOLD : "#FF5C5C" }}>
                            {progCmp.strengthPct === null ? "—" : `${progCmp.strengthPct >= 0 ? "+" : ""}${progCmp.strengthPct.toFixed(1)}%`}
                          </p>
                          <p className="text-xs" style={{ color: "#5C6B8A" }}>{progCmp.matchedCount} drill{progCmp.matchedCount === 1 ? "" : "s"} compared</p>
                        </div>
                        <div className="rounded-lg p-3" style={{ background: "#0A0E1A", border: "1px solid #232B40" }}>
                          <p className="text-xs" style={{ color: "#5C6B8A" }}>Skip adjustment</p>
                          <p className="text-lg font-bold tabular-nums" style={{ color: progCmp.skipAdj < 0 ? "#FF5C5C" : progCmp.skipAdj > 0 ? GOLD : "#F5F7FA" }}>
                            {progCmp.skipAdj > 0 ? "+" : ""}{progCmp.skipAdj.toFixed(1)}
                          </p>
                          <p className="text-xs" style={{ color: "#5C6B8A" }}>{progCmp.startSkipped} → {progCmp.endSkipped} skipped</p>
                        </div>
                        <div className="rounded-lg p-3" style={{ background: "#0A0E1A", border: "1px solid #232B40" }}>
                          <p className="text-xs" style={{ color: "#5C6B8A" }}>Drills done</p>
                          <p className="text-lg font-bold tabular-nums">{progCmp.startDone} → {progCmp.endDone}</p>
                          <p className="text-xs" style={{ color: "#5C6B8A" }}>start → end week</p>
                        </div>
                      </div>

                      <div className="rounded-lg overflow-hidden" style={{ border: "1px solid #232B40" }}>
                        <table className="w-full text-sm border-collapse">
                          <thead>
                            <tr style={{ background: "#0A0E1A" }}>
                              <th className="text-left px-3 py-2 font-medium" style={{ color: "#8B98B5", borderRight: "1px solid #232B40" }}>
                                Drill
                              </th>
                              <th className="text-center px-3 py-2 font-medium" style={{ color: STEEL, borderRight: "1px solid #232B40" }}>
                                {startWeekObj.label} (best set)
                              </th>
                              <th className="text-center px-3 py-2 font-medium" style={{ color: ACCENT, borderRight: "1px solid #232B40" }}>
                                {endWeekObj.label} (best set)
                              </th>
                              <th className="text-center px-3 py-2 font-medium" style={{ color: "#8B98B5" }}>
                                % Change
                              </th>
                            </tr>
                          </thead>
                          <tbody>
                            {progressRows.length === 0 && (
                              <tr>
                                <td colSpan={4} className="text-center py-6 text-sm" style={{ color: "#5C6B8A" }}>
                                  This group has no drills yet — add some in the Drill Library.
                                </td>
                              </tr>
                            )}
                            {progressRows.map((r, i) => (
                              <tr key={r.drillName} style={{ background: i % 2 === 0 ? "#0D1220" : "#0A0E1A" }}>
                                <td className="px-3 py-2" style={{ borderRight: "1px solid #232B40" }}>
                                  {r.drillName}
                                </td>
                                <td className="text-center px-3 py-2 tabular-nums" style={{ borderRight: "1px solid #232B40" }}>
                                  {r.start ? `${r.start.weight}${weightUnit} × ${r.start.reps}` : r.startSkipped ? <span style={{ color: "#FF5C5C" }}>Skipped</span> : <span style={{ color: "#5C6B8A" }}>No data</span>}
                                </td>
                                <td className="text-center px-3 py-2 tabular-nums" style={{ borderRight: "1px solid #232B40" }}>
                                  {r.end ? `${r.end.weight}${weightUnit} × ${r.end.reps}` : r.endSkipped ? <span style={{ color: "#FF5C5C" }}>Skipped</span> : <span style={{ color: "#5C6B8A" }}>No data</span>}
                                </td>
                                <td className="text-center px-3 py-2 font-semibold tabular-nums">
                                  {r.pct === null ? (
                                    r.status === "skipped" ? (
                                      <span style={{ color: "#FF5C5C" }}>Skipped</span>
                                    ) : r.status === "new" ? (
                                      <span style={{ color: STEEL }}>New</span>
                                    ) : r.status === "notlogged" ? (
                                      <span style={{ color: "#8B98B5" }}>Not logged</span>
                                    ) : (
                                      <span style={{ color: "#5C6B8A" }}>—</span>
                                    )
                                  ) : (
                                    <span style={{ color: r.pct >= 0 ? GOLD : "#FF5C5C" }}>
                                      {r.pct >= 0 ? "+" : ""}
                                      {r.pct.toFixed(1)}%
                                    </span>
                                  )}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </>
                  )}
                </>
              )}
            </div>
          </div>
        )}

        {/* Calendar day popup */}
        {calendarPopupDate && (
          <div
            onClick={() => setCalendarPopupDate(null)}
            style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.6)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 50, padding: "16px" }}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              style={{ background: "#121826", border: `1px solid ${GOLD}`, borderRadius: "8px", padding: "18px 20px", maxWidth: "560px", width: "100%", maxHeight: "80vh", overflowY: "auto" }}
            >
              <div className="flex items-center justify-between mb-3">
                <p className="text-sm font-semibold" style={{ color: calendarPopupIsRest ? "#F0D98A" : GOLD }}>
                  {calendarPopupDate}
                  {calendarPopupIsRest ? " — Rest Day" : calendarPopupGroupLabel ? ` — ${calendarPopupGroupLabel}` : ""}
                </p>
                <button onClick={() => setCalendarPopupDate(null)} style={{ color: "#5C6B8A" }}>
                  <X size={16} />
                </button>
              </div>
              {calendarPopupIsRest ? (
                <p className="text-sm" style={{ color: "#5C6B8A" }}>
                  Marked as a rest day — no drills logged.
                </p>
              ) : calendarPopupRows.length === 0 ? (
                <p className="text-sm" style={{ color: "#5C6B8A" }}>
                  No drills logged.
                </p>
              ) : (
                <table className="w-full border-collapse" style={{ fontSize: "11px" }}>
                  <thead>
                    <tr>
                      <td></td>
                      {SET_TINTS.map((t, si) => (
                        <td key={si} colSpan={2} className="text-center font-semibold" style={{ background: t.bg, color: t.text, padding: "4px" }}>
                          Set {si + 1}
                        </td>
                      ))}
                    </tr>
                    <tr>
                      <td></td>
                      {SET_TINTS.map((t, si) => (
                        <React.Fragment key={si}>
                          <td className="text-center" style={{ background: t.bg, color: "#8B98B5", fontSize: "9px", padding: "1px 4px" }}>
                            {weightUnit}
                          </td>
                          <td className="text-center" style={{ background: t.bg, color: "#8B98B5", fontSize: "9px", padding: "1px 4px" }}>
                            reps
                          </td>
                        </React.Fragment>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {calendarPopupRows.map((row) => (
                      <tr key={row.id}>
                        <td className="py-1" style={{ color: "#F5F7FA" }}>
                          {row.name || "—"}
                        </td>
                        {row.skipped && (
                          <td colSpan={8} className="text-center text-xs font-semibold" style={{ color: "#FF5C5C", padding: "5px 4px" }}>
                            Skipped
                          </td>
                        )}
                        {!row.skipped && row.sets.map((s, si) => (
                          <React.Fragment key={si}>
                            <td className="text-center" style={{ background: SET_TINTS[si].bg, color: "#F5F7FA", padding: "5px 4px" }}>
                              {s.weight || "—"}
                            </td>
                            <td className="text-center" style={{ background: SET_TINTS[si].bg, color: "#F5F7FA", padding: "5px 4px" }}>
                              {s.reps || "—"}
                            </td>
                          </React.Fragment>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
