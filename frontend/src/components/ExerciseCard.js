// src/components/ExerciseCard.js
import React, { useEffect, useMemo, useRef, useState } from "react";
import { ChevronDown, ChevronUp, Timer, Video, Shuffle, Plus, Minus, Check } from "lucide-react";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Textarea } from "./ui/textarea";
import { Badge } from "./ui/badge";
import { toast } from "sonner";
import { getVideoLinks, getWorkouts, getProgressionSettings, getSettings } from "../utils/storage";
import { EXERCISE_ALTERNATIVES } from "../data/workoutData";

const clampInt = (n, min, max) => Math.max(min, Math.min(max, Math.trunc(n)));
const normKey = (v) => (v || "").toString().trim().toLowerCase().replace(/\s+/g, "_");
const toNumOrNull = (v) => (v === "" || v == null ? null : Number.isFinite(Number(v)) ? Number(v) : null);
const round1 = (n) => (Number.isFinite(Number(n)) ? Math.round(Number(n) * 10) / 10 : n);
const fmt1 = (n) => {
  const x = Number(n);
  return !Number.isFinite(x) ? "" : Number.isInteger(x) ? String(x) : round1(x).toFixed(1);
};
const truncateToLength = (v, maxLen = 10) =>
  v == null ? "" : String(v).length <= maxLen ? String(v) : `${String(v).slice(0, maxLen - 1)}…`;

const normalizeGoalReps = (goalReps, count) => {
  const base = Array.isArray(goalReps) ? goalReps : [];
  return Array.from({ length: count }, (_, i) => base[i] ?? base[0] ?? 8);
};

const normalizeSets = (setsData, count) => {
  const base = Array.isArray(setsData) ? setsData : [];
  return Array.from({ length: count }, (_, i) => {
    const s = base[i] || {};
    return { weight: s.weight ?? "", reps: s.reps ?? "", completed: !!s.completed };
  });
};

const normalizeWeightForMode = (value, targetMode) => {
  const n = toNumOrNull(value);
  if (!Number.isFinite(n)) return "";
  const abs = Math.abs(n);
  return abs === 0 ? 0 : targetMode === "assisted" ? -abs : abs;
};

const formatLastWorkoutSetSummary = (set) => {
  const w = toNumOrNull(set?.weight);
  const r = toNumOrNull(set?.reps);
  return Number.isFinite(w) && Number.isFinite(r) ? truncateToLength(`${fmt1(w)} × ${fmt1(r)}`, 10) : null;
};

const bestSetFromHistory = (exerciseKey) => {
  let best = null;
  (getWorkouts?.() || []).forEach((w) => {
    (w?.exercises || []).forEach((ex) => {
      if (normKey(ex?.id || ex?.name) !== exerciseKey) return;
      (ex?.sets || []).forEach((s) => {
        const ww = toNumOrNull(s?.weight);
        const rr = toNumOrNull(s?.reps);
        if (!Number.isFinite(ww) || !Number.isFinite(rr)) return;
        if (!best || ww > best.weight || (ww === best.weight && rr > best.reps)) {
          best = { weight: ww, reps: rr, date: w?.date || null };
        }
      });
    });
  });
  return best;
};

const getHistoryBests = (exerciseKey) => {
  const b = {
    maxWeighted: -Infinity,
    bestAssist: Infinity,
    maxCompleteWeighted: -Infinity,
    maxIncompleteWeighted: -Infinity,
    bestCompleteAssist: Infinity,
    bestIncompleteAssist: Infinity,
  };
  (getWorkouts?.() || []).forEach((w) => {
    (w?.exercises || []).forEach((ex) => {
      if (normKey(ex?.id || ex?.name) !== exerciseKey) return;
      (ex?.sets || []).forEach((s) => {
        const ww = toNumOrNull(s?.weight);
        if (!Number.isFinite(ww)) return;
        const done = !!s?.completed;
        if (ww >= 0) {
          b.maxWeighted = Math.max(b.maxWeighted, ww);
          if (done) b.maxCompleteWeighted = Math.max(b.maxCompleteWeighted, ww);
          else b.maxIncompleteWeighted = Math.max(b.maxIncompleteWeighted, ww);
        } else {
          b.bestAssist = Math.min(b.bestAssist, ww);
          if (done) b.bestCompleteAssist = Math.min(b.bestCompleteAssist, ww);
          else b.bestIncompleteAssist = Math.min(b.bestIncompleteAssist, ww);
        }
      });
    });
  });
  return Object.fromEntries(Object.entries(b).map(([k, v]) => [k, Number.isFinite(v) ? v : null]));
};

const ExerciseCard = ({
  exercise,
  lastWorkoutData,
  onSetComplete,
  onWeightChange,
  onNotesChange,
  onRestTimer,
  onAddSet,
  onOpenVideo,
}) => {
  const desiredSetsCount = useMemo(() => {
    const liveLen = Array.isArray(exercise?.setsData) ? exercise.setsData.length : 0;
    return clampInt(liveLen > 0 ? liveLen : Number(exercise?.sets ?? 3), 1, 40);
  }, [exercise?.setsData, exercise?.sets]);

  const goalReps = useMemo(() => normalizeGoalReps(exercise?.goalReps, desiredSetsCount), [exercise?.goalReps, desiredSetsCount]);
  const [expanded, setExpanded] = useState(false);
  const [notes, setNotes] = useState(exercise?.userNotes || "");
  const [videoLink, setVideoLink] = useState("");
  const [sets, setSets] = useState(() => normalizeSets(exercise?.setsData, desiredSetsCount));
  const [mode, setMode] = useState(() =>
    (exercise?.setsData || []).some((s) => Number(s.weight) < 0) ? "assisted" : "weighted"
  );
  const [settingsVersion, setSettingsVersion] = useState(0);

  const userChoseModeRef = useRef(false);
  const lastExerciseIdRef = useRef(exercise?.id || "");
  const exerciseKey = useMemo(() => normKey(exercise?.id || exercise?.name), [exercise?.id, exercise?.name]);

  const pr = useMemo(() => bestSetFromHistory(exerciseKey), [exerciseKey]);
  const historyBests = useMemo(() => getHistoryBests(exerciseKey), [exerciseKey]);
  const bestFromCurrentSets = useMemo(() => {
    const nums = sets.map((s) => toNumOrNull(s?.weight)).filter(Number.isFinite);
    return nums.length ? Math.max(...nums) : null;
  }, [sets]);

  useEffect(() => {
    setSets(normalizeSets(exercise?.setsData, desiredSetsCount));
    setNotes(exercise?.userNotes || "");
    setVideoLink(getVideoLinks()?.[exercise?.id] || "");
  }, [exercise?.setsData, exercise?.userNotes, exercise?.id, desiredSetsCount]);

  useEffect(() => {
    const currentId = exercise?.id || "";
    if (currentId !== lastExerciseIdRef.current) {
      lastExerciseIdRef.current = currentId;
      userChoseModeRef.current = false;
      setMode((exercise?.setsData || []).some((s) => Number(s.weight) < 0) ? "assisted" : "weighted");
    }
  }, [exercise?.id, exercise?.setsData]);

  useEffect(() => {
    const handler = () => setSettingsVersion((v) => v + 1);
    const events = ["storage", "gymapp:settingsChanged", "gymapp:progressionChanged"];
    events.forEach((ev) => window.addEventListener(ev, handler));
    return () => events.forEach((ev) => window.removeEventListener(ev, handler));
  }, []);

  const pushUp = (nextSets) => {
    setSets(nextSets);
    onWeightChange?.(
      exercise,
      nextSets.map((s) => ({
        weight: s.weight === "" ? "" : Number(s.weight),
        reps: s.reps === "" ? "" : Number(s.reps),
        completed: !!s.completed,
      }))
    );
  };

  const handleHeaderToggle = (e) => {
    if (!e.target.closest("button, a, input, textarea, select, [data-no-toggle]")) setExpanded((v) => !v);
  };

  const toggleMode = (nextMode) => {
    if (nextMode === mode) return;
    userChoseModeRef.current = true;
    setMode(nextMode);
    pushUp(sets.map((s) => (s.weight === "" ? s : { ...s, weight: normalizeWeightForMode(s.weight, nextMode) })));
  };

  const completedCount = useMemo(() => sets.filter((s) => s.completed).length, [sets]);
  const isExerciseComplete = useMemo(() => sets.length > 0 && sets.every((s) => !!s.completed), [sets]);

  const topLineLabel = useMemo(() => {
    const parts = [];
    if (Number.isFinite(historyBests?.maxWeighted)) parts.push(`Max: ${fmt1(historyBests.maxWeighted)}`);
    if (Number.isFinite(historyBests?.bestAssist)) parts.push(`Best assist: ${fmt1(historyBests.bestAssist)}`);
    return parts.length ? parts.join(" • ") : null;
  }, [historyBests]);

  const completeIncompleteLabel = useMemo(() => {
    const isW = mode === "weighted";
    const cVal = isW ? historyBests?.maxCompleteWeighted : historyBests?.bestCompleteAssist;
    const iVal = isW ? historyBests?.maxIncompleteWeighted : historyBests?.bestIncompleteAssist;
    const parts = [
      Number.isFinite(cVal) ? `${isW ? "Max complete" : "Assist complete"}: ${fmt1(cVal)}` : null,
      Number.isFinite(iVal) ? `${isW ? "Max incomplete" : "Assist incomplete"}: ${fmt1(iVal)}` : null,
    ].filter(Boolean);
    return parts.length ? parts.join(" • ") : null;
  }, [historyBests, mode]);

  const showAlternativesToast = () => {
    const alts = exercise?.id ? EXERCISE_ALTERNATIVES?.[exercise.id] : null;
    if (!alts?.length) {
      toast.message("Alternatives", { description: "No alternatives saved for this exercise." });
      return;
    }
    toast.message("Alternatives", {
      description: (
        <div className="mt-1 space-y-1">
          {alts.slice(0, 8).map((a, i) => (
            <div key={i} className="text-sm">- {a}</div>
          ))}
          {alts.length > 8 && <div className="text-xs text-muted-foreground mt-1">+{alts.length - 8} more…</div>}
        </div>
      ),
    });
  };

  const handleRemoveSet = () => {
    if (sets.length <= 1) {
      toast.message("Can't remove", { description: "You need at least 1 set." });
      return;
    }
    pushUp(sets.slice(0, -1));
    toast.success("Set removed", { duration: 1200 });
  };

  const progressionSettings = useMemo(() => getProgressionSettings?.() || {}, [settingsVersion]);
  const appSettings = useMemo(() => getSettings?.() || {}, [settingsVersion]);
  const globalIncrement = useMemo(() => {
    const unit = (appSettings?.weightUnit || "kg").toLowerCase();
    const inc = Number(unit === "lbs" ? progressionSettings?.globalIncrementLbs : progressionSettings?.globalIncrementKg);
    return Number.isFinite(inc) ? inc : 0;
  }, [appSettings?.weightUnit, progressionSettings]);

  const clampToMode = (value, currentMode) => {
    const n = Number(value);
    if (!Number.isFinite(n)) return value;
    return currentMode === "weighted" ? Math.max(0, n) : Math.min(0, n);
  };

  const suggestedWeights = useMemo(() => {
    const count = desiredSetsCount;
    const scheme = String(exercise?.repScheme || "").trim().toLowerCase();
    const isRPT = scheme === "rpt";
    const isKinoOrPause = scheme.includes("kino") || scheme.includes("pause");
    const out = new Array(count).fill(null);

    const lastSets = Array.isArray(lastWorkoutData?.sets) ? lastWorkoutData.sets : [];
    const lastWeights = lastSets.map((s) => toNumOrNull(s?.weight));
    const lastReps = lastSets.map((s) => toNumOrNull(s?.reps));

    let heaviestIdx = -1;
    let heaviestVal = -Infinity;
    lastWeights.forEach((w, i) => {
      if (Number.isFinite(w) && w > heaviestVal) {
        heaviestVal = w;
        heaviestIdx = i;
      }
    });

    let base = isKinoOrPause
      ? heaviestIdx >= 0 ? lastWeights[heaviestIdx] : bestFromCurrentSets
      : Number.isFinite(lastWeights[0]) ? lastWeights[0] : bestFromCurrentSets;
    if (Number.isFinite(base)) base = clampToMode(base, mode);

    const shouldBump = (() => {
      if (!Number.isFinite(base) || !Number.isFinite(globalIncrement) || globalIncrement === 0) return false;
      if (isRPT) {
        const r = lastReps[0], g = toNumOrNull(goalReps?.[0]);
        return Number.isFinite(r) && Number.isFinite(g) && r >= g;
      }
      if (isKinoOrPause) {
        const r = heaviestIdx >= 0 ? lastReps[heaviestIdx] : null;
        const g = toNumOrNull(goalReps?.[Math.max(0, count - 1)] ?? goalReps?.[0]);
        return Number.isFinite(r) && Number.isFinite(g) && r >= g;
      }
      return false;
    })();

    if (shouldBump) base = clampToMode(base + globalIncrement, mode);

    if (!Number.isFinite(base)) {
      lastWeights.slice(0, count).forEach((w, i) => {
        if (Number.isFinite(w)) out[i] = round1(clampToMode(w, mode));
      });
      return out;
    }

    if (isRPT) {
      const p2 = Number(progressionSettings?.rptSet2Percentage ?? 90);
      const p3 = Number(progressionSettings?.rptSet3Percentage ?? 80);
      out[0] = round1(clampToMode(base, mode));
      if (count >= 2) out[1] = round1(clampToMode(Number.isFinite(p2) ? (base * p2) / 100 : base, mode));
      if (count >= 3) out[2] = round1(clampToMode(Number.isFinite(p3) ? (base * p3) / 100 : base, mode));
      for (let i = 3; i < count; i++) {
        out[i] = round1(clampToMode(Number.isFinite(lastWeights[i]) ? lastWeights[i] : out[i - 1], mode));
      }
      return out;
    }

    if (isKinoOrPause) {
      if (!Number.isFinite(globalIncrement) || globalIncrement === 0) {
        return out.map(() => round1(clampToMode(base, mode)));
      }
      const start = mode === "weighted" ? Math.max(0, base - globalIncrement * (count - 1)) : Math.min(0, base);
      return out.map((_, i) => round1(clampToMode(start + globalIncrement * i, mode)));
    }

    return out.map((_, i) => round1(clampToMode(Number.isFinite(lastWeights[i]) ? lastWeights[i] : base, mode)));
  }, [desiredSetsCount, exercise?.repScheme, goalReps, lastWorkoutData, bestFromCurrentSets, globalIncrement, progressionSettings, mode]);

  const suggestedWeightForSet = (i) =>
    Number.isFinite(suggestedWeights?.[i]) ? fmt1(suggestedWeights[i]) : mode === "assisted" ? "Assist" : "Weight";

  const handleSetComplete = (setIndex) => {
    const next = [...sets];
    const wasCompleted = sets[setIndex].completed;
    const current = { ...next[setIndex] };

    if (!wasCompleted) {
      if (current.reps === "" || current.reps == null) {
        const gr = Number(goalReps?.[setIndex]);
        if (Number.isFinite(gr)) current.reps = gr;
      }
      current.completed = true;
    } else {
      current.completed = false;
    }
    next[setIndex] = current;

    pushUp(next);
    onSetComplete?.(exercise, next[setIndex], false);

    if (!wasCompleted && setIndex < sets.length - 1) {
      setTimeout(() => onRestTimer?.(exercise?.restTime ?? 120), 100);
    }
  };

  const lastWorkoutSetSummary = useMemo(() => {
    if (!Array.isArray(lastWorkoutData?.sets)) return [];
    return lastWorkoutData.sets
      .map((s, idx) => {
        const summary = formatLastWorkoutSetSummary(s);
        return summary ? `${idx + 1}: ${summary}` : null;
      })
      .filter(Boolean);
  }, [lastWorkoutData]);

  const hasVideo = !!videoLink;
  const showExerciseInfoNotes = !!(exercise?.notes && String(exercise.notes).trim());

  return (
    <div
      className={`relative overflow-hidden rounded-xl border ${
        isExerciseComplete ? "bg-primary/10 border-primary/40" : "bg-card border-border"
      }`}
    >
      {isExerciseComplete && (
        <div className="pointer-events-none absolute right-4 top-4 opacity-20">
          <Check className="w-16 h-16" />
        </div>
      )}

      <div
        role="button"
        tabIndex={0}
        className="w-full text-left p-4 cursor-pointer select-none"
        onClick={handleHeaderToggle}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            setExpanded((v) => !v);
          }
        }}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex-1 min-w-0">
            <h3 className="font-bold truncate text-foreground">{exercise?.name || "Exercise"}</h3>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
              <span>{completedCount}/{sets.length} sets</span>
              {exercise?.repScheme && <Badge variant="secondary" className="text-[10px]">{exercise.repScheme}</Badge>}
              {pr?.weight != null && pr?.reps != null && (
                <span className="text-foreground font-semibold">PR: {fmt1(pr.weight)} × {pr.reps}</span>
              )}
              {isExerciseComplete && <Badge className="bg-primary/20 text-primary border-primary/40">Completed</Badge>}
            </div>

            <div className="mt-2 inline-flex border border-border rounded-md overflow-hidden" data-no-toggle>
              {[
                { key: "weighted", label: "Weighted", activeClass: "bg-primary/20 text-primary" },
                { key: "assisted", label: "Assisted", activeClass: "bg-[hsl(var(--accent-strong)/0.20)] text-[hsl(var(--accent-strong))]" },
              ].map(({ key, label, activeClass }) => (
                <button
                  key={key}
                  type="button"
                  data-no-toggle
                  className={`px-2 py-1 text-[11px] ${mode === key ? activeClass : "text-muted-foreground hover:bg-muted/40"}`}
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    toggleMode(key);
                  }}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={!hasVideo}
              onClick={(e) => {
                e.stopPropagation();
                if (hasVideo) onOpenVideo?.(exercise, videoLink);
              }}
              title={hasVideo ? "Watch exercise video" : "No video link saved"}
              data-no-toggle
              className={hasVideo ? "hover:bg-muted/40" : "text-muted-foreground"}
            >
              <Video className={hasVideo ? "w-4 h-4 text-[hsl(var(--accent-strong))]" : "w-4 h-4"} />
            </Button>
            {expanded ? <ChevronUp className="w-5 h-5" /> : <ChevronDown className="w-5 h-5" />}
          </div>
        </div>
      </div>

      {expanded && (
        <div className="px-4 pb-4 space-y-3">
          {topLineLabel && <div className="text-xs text-foreground font-semibold">{topLineLabel}</div>}
          {completeIncompleteLabel && <div className="text-xs text-muted-foreground">{completeIncompleteLabel}</div>}

          {lastWorkoutSetSummary.length > 0 && (
            <div className="text-[11px] text-muted-foreground border border-border rounded-lg p-2 bg-muted/20">
              <div className="font-semibold text-foreground mb-1">Last time</div>
              <div className="flex flex-wrap gap-x-2 gap-y-1">
                {lastWorkoutSetSummary.map((line, idx) => (
                  <span key={`${line}-${idx}`} className="whitespace-nowrap">{line}</span>
                ))}
              </div>
            </div>
          )}

          <div className="space-y-2">
            {sets.map((s, i) => (
              <div key={`${i}-${s.completed ? "c" : "n"}`} className="grid grid-cols-[60px_1fr_1fr_44px] gap-2 items-center">
                <span className="text-xs text-muted-foreground">Set {i + 1}</span>
                <Input
                  type="number"
                  inputMode="decimal"
                  step="0.1"
                  value={s.weight}
                  placeholder={suggestedWeightForSet(i)}
                  onChange={(e) => {
                    const raw = e.target.value;
                    const next = [...sets];
                    if (raw === "") {
                      next[i] = { ...s, weight: "" };
                      pushUp(next);
                      return;
                    }
                    const normalized = normalizeWeightForMode(raw, mode);
                    if (normalized === "") return;
                    next[i] = { ...s, weight: normalized };
                    pushUp(next);
                  }}
                />
                <Input
                  type="number"
                  value={s.reps}
                  placeholder={`${goalReps[i] ?? 8}`}
                  onChange={(e) => {
                    const raw = e.target.value;
                    const next = [...sets];
                    if (raw === "") {
                      next[i] = { ...s, reps: "" };
                      pushUp(next);
                      return;
                    }
                    const n = Number(raw);
                    if (!Number.isFinite(n)) return;
                    next[i] = { ...s, reps: n };
                    pushUp(next);
                  }}
                />
                <Button
                  type="button"
                  size="sm"
                  variant={s.completed ? "default" : "outline"}
                  className={s.completed ? "shadow-sm" : "bg-background hover:bg-muted/40"}
                  onClick={(e) => {
                    e.stopPropagation();
                    handleSetComplete(i);
                  }}
                >
                  ✓
                </Button>
              </div>
            ))}
          </div>

          <Textarea
            value={notes}
            placeholder="Workout notes…"
            className="min-h-[70px]"
            onChange={(e) => setNotes(e.target.value)}
            onBlur={() => onNotesChange?.(exercise, notes)}
          />

          {showExerciseInfoNotes && (
            <div className="text-xs text-muted-foreground p-3 bg-muted/30 rounded-lg border border-border">
              <div className="text-[11px] font-semibold text-foreground mb-1">Exercise notes</div>
              <div className="whitespace-pre-wrap">{String(exercise.notes).trim()}</div>
            </div>
          )}

          <div className="flex flex-wrap gap-2">
            {onRestTimer && (
              <Button type="button" variant="outline" size="sm" onClick={(e) => { e.stopPropagation(); onRestTimer?.(exercise?.restTime ?? 120); }}>
                <Timer className="w-4 h-4 mr-1" />Rest
              </Button>
            )}
            <Button type="button" variant="outline" size="sm" onClick={(e) => { e.stopPropagation(); onAddSet?.(exercise); }}>
              <Plus className="w-4 h-4 mr-1" />Set
            </Button>
            <Button type="button" variant="outline" size="sm" disabled={sets.length <= 1} onClick={(e) => { e.stopPropagation(); handleRemoveSet(); }}>
              <Minus className="w-4 h-4 mr-1" />Set
            </Button>
            <Button type="button" variant="outline" size="sm" onClick={(e) => { e.stopPropagation(); showAlternativesToast(); }}>
              <Shuffle className="w-4 h-4 mr-1" />Alternatives
            </Button>
          </div>
        </div>
      )}
    </div>
  );
};

export default ExerciseCard;
