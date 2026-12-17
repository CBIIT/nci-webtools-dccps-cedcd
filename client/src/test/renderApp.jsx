import React from "react";
import { render } from "@testing-library/react";
import { Provider } from "react-redux";
import { MemoryRouter } from "react-router-dom";
import { configureStore } from "@reduxjs/toolkit";
import reducer from "../reducers";
import { initializeLookup } from "../reducers/lookupReducer";
import { fetchUser } from "../reducers/user";
import App from "../components/App/App";

// Same store options as src/index.jsx.
export function createStore(preloadedState) {
  return configureStore({
    reducer,
    preloadedState,
    middleware: (getDefaultMiddleware) =>
      getDefaultMiddleware({ thunk: true, serializableCheck: false, immutableCheck: false }),
  });
}

// Renders `ui` inside the Redux provider and a MemoryRouter. Call mockFetch() first.
export function renderWithProviders(ui, { route = "/", store = createStore(), routerProps = {} } = {}) {
  const result = render(
    <Provider store={store}>
      <MemoryRouter initialEntries={[route]} {...routerProps}>
        {ui}
      </MemoryRouter>
    </Provider>,
  );
  return { ...result, store };
}

// Bootstraps the store like src/index.jsx, then renders <App /> at `route`.
export async function renderApp(route = "/", options = {}) {
  const store = options.store || createStore();
  await store.dispatch(initializeLookup());
  await store.dispatch(fetchUser());
  return renderWithProviders(<App />, { ...options, route, store });
}
