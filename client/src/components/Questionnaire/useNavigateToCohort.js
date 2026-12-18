import { useCallback } from "react";
import { useDispatch, useSelector } from "react-redux";
import { useLocation, useNavigate } from "react-router-dom";
import { setUser, updateUser } from "../../reducers/user";

// Saving a published cohort creates a draft copy with a new id. Moves the questionnaire to that id
// with one history entry. The user's cohort list is refreshed first, because Questionnaire only
// lets a CohortAdmin open cohorts on that list.
export default function useNavigateToCohort() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const cohorts = useSelector((state) => state.user?.cohorts);

  return useCallback(
    async (newCohortId) => {
      let refreshed = false;
      try {
        const response = await fetch("/api/user-session");
        const user = (await response.json())?.user;
        if (user?.role) {
          dispatch(setUser(user));
          refreshed = true;
        }
      } catch (e) {
        console.log(e);
      }
      if (!refreshed && cohorts && !cohorts.some((c) => +c.id === +newCohortId)) {
        const currentId = pathname.match(/(\d+)$/)?.[1];
        const current = cohorts.find((c) => +c.id === +currentId);
        dispatch(updateUser({ cohorts: [...cohorts, { ...current, id: +newCohortId }] }));
      }
      navigate(pathname.replace(/\d+$/, newCohortId));
    },
    [dispatch, navigate, pathname, cohorts],
  );
}
