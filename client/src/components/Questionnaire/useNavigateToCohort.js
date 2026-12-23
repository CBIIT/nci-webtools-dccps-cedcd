import { useCallback, useEffect } from "react";
import { useStore } from "react-redux";
import { useLocation, useNavigate } from "react-router-dom";
import { setUser, updateUser } from "../../reducers/user";

async function refreshSession(store, session) {
  try {
    const response = await fetch("/api/user-session");
    if (!response.ok) return;
    const result = await response.json();
    // A later session update (including logout) takes precedence.
    if (store.getState().user !== session) return;
    if (result?.user?.role) store.dispatch(setUser(result.user));
    else if (result === null || result?.authenticated === false) store.dispatch(setUser({}));
  } catch (error) {
    console.warn("Could not refresh the session after saving the draft", error);
  }
}

// Only called with the draft ID returned by a successful questionnaire save.
export default function useNavigateToCohort() {
  const store = useStore();
  const navigate = useNavigate();
  const { pathname, state } = useLocation();

  // The server returns just one editable ID per acronym. Refresh only after
  // the new route commits, even when Save & Continue changes the mounted form.
  useEffect(() => {
    if (!state?.draftFrom) return;
    const { cohorts } = store.getState().user;
    if (!cohorts?.some((c) => +c.id === state.draftFrom)) return;
    // Keep just the draft if the refresh fails, including when the user goes Back.
    store.dispatch(updateUser({ cohorts: cohorts.filter((c) => +c.id !== state.draftFrom) }));
    refreshSession(store, store.getState().user);
  }, [state, store]);

  return useCallback(
    (newCohortId) => {
      const match = pathname.match(/^(.*\/)(\d+)\/?$/);
      if (!match) return;
      const [, base, currentId] = match;
      const { cohorts = [] } = store.getState().user;
      const current = cohorts.find((c) => +c.id === +currentId);

      // Bridge the two routes only for an already assigned cohort. Otherwise
      // Questionnaire would briefly render the picker and reset the next form.
      if (current && !cohorts.some((c) => +c.id === +newCohortId)) {
        store.dispatch(updateUser({ cohorts: [...cohorts, { ...current, id: +newCohortId }] }));
      }
      navigate(base + newCohortId, { state: { draftFrom: +currentId } });
    },
    [store, navigate, pathname],
  );
}
