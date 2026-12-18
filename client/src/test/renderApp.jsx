import React from "react";
import { act, render } from "@testing-library/react";
import { Provider } from "react-redux";
import { createBrowserRouter, createMemoryRouter, RouterProvider } from "react-router-dom";
import { configureStore } from "@reduxjs/toolkit";
import reducer from "../reducers";
import { initializeLookup } from "../reducers/lookupReducer";
import { fetchUser } from "../reducers/user";
import App from "../components/App/App";
import { getBasename } from "../basename";

// Same store options as src/index.jsx.
export function createStore(preloadedState) {
  return configureStore({
    reducer,
    preloadedState,
    middleware: (getDefaultMiddleware) =>
      getDefaultMiddleware({ thunk: true, serializableCheck: false, immutableCheck: false }),
  });
}

// Renders `ui` inside the Redux provider and a data memory router (needed by useBlocker) at `route`.
// `path` is the route pattern, for components that read useParams. Returns the router, so tests can
// call router.navigate() and read router.state.location. Call mockFetch() first.
export function renderWithProviders(
  ui,
  { route = "/", path = "*", store = createStore(), initialEntries = [route] } = {},
) {
  const router = createMemoryRouter([{ path, element: ui }], { initialEntries });
  const result = render(
    <Provider store={store}>
      <RouterProvider router={router} />
    </Provider>,
  );
  return { ...result, store, router };
}

// Like renderWithProviders, but with a browser router at `url` (jsdom's real window.history), using
// the app's /cedcd basename detection. Reset the URL with window.history.replaceState after the test.
export function renderAtUrl(ui, { url, path = "*", store = createStore() }) {
  window.history.replaceState(null, "", url);
  const router = createBrowserRouter([{ path, element: ui }], { basename: getBasename() || "/" });
  const result = render(
    <Provider store={store}>
      <RouterProvider router={router} />
    </Provider>,
  );
  return { ...result, store, router };
}

// The pages MainContent loads with React.lazy. Awaiting them lets the first render's Suspense resolve.
const lazyPages = import.meta.glob([
  "../components/{Home,Details,Enrollment,Cancer,Biospecimen,About,Information,Contact}/*.jsx",
  "../components/{Questionnaire,Admin,EditCohort,SelectCohort}/*.jsx",
  "!**/*.test.jsx",
]);

// Bootstraps the store like src/index.jsx, then renders <App /> at `route` and waits for the lazy page.
export async function renderApp(route = "/", options = {}) {
  const store = options.store || createStore();
  await store.dispatch(initializeLookup());
  await store.dispatch(fetchUser());
  const result = renderWithProviders(<App />, { ...options, route, store });
  await act(() => Promise.all(Object.values(lazyPages).map((load) => load())));
  return result;
}
