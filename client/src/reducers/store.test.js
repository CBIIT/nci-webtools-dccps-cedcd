import Actions from "../actions";
import { mockFetch } from "../test/mockFetch";
import { createStore } from "../test/renderApp";
import { initializeLookup } from "./lookupReducer";
import { fetchUser } from "./user";

const reducerModules = import.meta.glob("./*.js", { eager: true });

// Every hand-written action creator, from src/actions and the named exports of src/reducers.
const actionCreators = [
  ...Object.entries(Actions).flatMap(([group, creators]) =>
    Object.entries(creators).map(([name, fn]) => [`actions/${group}.${name}`, fn]),
  ),
  ...Object.entries(reducerModules).flatMap(([file, mod]) =>
    Object.entries(mod)
      .filter(([name, fn]) => name !== "default" && typeof fn === "function")
      .map(([name, fn]) => [`reducers/${file.slice(2)}.${name}`, fn]),
  ),
];

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it("starts with every state slice", () => {
  expect(Object.keys(createStore().getState()).sort()).toEqual(
    [
      "cancerInfoReducer",
      "cohort",
      "cohortErrorReducer",
      "cohortIDReducer",
      "cohortReducer",
      "cohortStatusReducer",
      "dataLinkageReducer",
      "enrollmentCountErrorReducer",
      "enrollmentCountsReducer",
      "lookupReducer",
      "majorContentErrorReducer",
      "majorContentReducer",
      "mortalityReducer",
      "sectionReducer",
      "specimenInfoErrorReducer",
      "specimenReducer",
      "unsavedChangesReducer",
      "user",
    ].sort(),
  );
});

// Redux 5 throws when an action's type isn't a string.
it("creates every action with a string type", () => {
  expect(actionCreators.length).toBeGreaterThan(400);
  const invalid = actionCreators
    .map(([name, create]) => [name, create("value", "value")])
    .filter(([, action]) => typeof action !== "function" && typeof action?.type !== "string")
    .map(([name]) => name);
  expect(invalid).toEqual([]);
});

it("dispatches the bootstrap thunks from index.jsx", async () => {
  const lookup = { gender: [{ id: 1, gender: "Female" }] };
  const user = { id: 7, name: "Admin", role: "SystemAdmin" };
  mockFetch([
    ["GET", /^\/api\/questionnaire\/lookup$/, () => lookup],
    ["GET", /^\/api\/user-session$/, () => ({ user })],
  ]);
  const store = createStore();

  await store.dispatch(initializeLookup());
  await store.dispatch(fetchUser());

  expect(store.getState().lookupReducer).toEqual(lookup);
  expect(store.getState().user).toEqual(user);
});

it("stores the error when the user session request fails", async () => {
  vi.spyOn(console, "log").mockImplementation(() => {});
  vi.stubGlobal("fetch", vi.fn(() => Promise.reject(new Error("offline"))));
  const store = createStore();

  await store.dispatch(fetchUser());

  expect(store.getState().user).toEqual({ error: "Error: offline" });
});
