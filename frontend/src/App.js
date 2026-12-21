// =====================
// Workout Draft (unsaved)
// =====================
export const getWorkoutDraft = () => {
  return getStorageData(STORAGE_KEYS.WORKOUT_DRAFT);
};

export const setWorkoutDraft = (draft) => {
  if (!draft || typeof draft !== "object") {
    return setStorageDataAndEmit(
      STORAGE_KEYS.WORKOUT_DRAFT,
      draft,
      APP_EVENTS.WORKOUT_DRAFT_CHANGED
    );
  }

  const normalizedType = (draft.workoutType || draft.type || "")
    .toString()
    .trim()
    .toUpperCase();

  const enriched = {
    ...draft,
    ...(normalizedType
      ? { workoutType: normalizedType, type: normalizedType }
      : {}),
    startedAt: draft.startedAt || new Date().toISOString(),
    date: draft.date || toISODateOnly(new Date()),
  };

  return setStorageDataAndEmit(
    STORAGE_KEYS.WORKOUT_DRAFT,
    enriched,
    APP_EVENTS.WORKOUT_DRAFT_CHANGED
  );
};

// Alias some older imports may use
export const saveWorkoutDraft = (draft) => setWorkoutDraft(draft);

export const clearWorkoutDraft = () => {
  try {
    localStorage.removeItem(STORAGE_KEYS.WORKOUT_DRAFT);
    emit(APP_EVENTS.WORKOUT_DRAFT_CHANGED);
    return true;
  } catch (e) {
    console.error("Failed to clear workout draft", e);
    return false;
  }
};

export const isWorkoutDraftForToday = (draft = getWorkoutDraft()) => {
  if (!draft || typeof draft !== "object") return false;

  const today = toISODateOnly(new Date());

  if (draft.date) return String(draft.date).slice(0, 10) === today;
  if (draft.startedAt) return toISODateOnly(draft.startedAt) === today;

  return false;
};

// Set / change the draft workout type without overwriting the rest of the draft
export const setDraftWorkoutType = (type) => {
  const t = (type || "").toString().trim().toUpperCase();
  const draft = getWorkoutDraft();

  const nextDraft =
    draft && typeof draft === "object"
      ? { ...draft, type: t, workoutType: t }
      : {
          type: t,
          workoutType: t,
          startedAt: new Date().toISOString(),
          date: toISODateOnly(new Date()),
        };

  return setWorkoutDraft(nextDraft);
};
