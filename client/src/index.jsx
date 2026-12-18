import React, { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { configureStore } from "@reduxjs/toolkit";
import { Provider } from "react-redux";
import reducer from "./reducers";
import { initializeLookup } from "./reducers/lookupReducer";
import { fetchUser } from "./reducers/user";
import RoutedApp, { createAppRouter } from "./components/RoutedApp/RoutedApp";
import { rootErrorHandlers } from "./reportError";
import "./index.scss";

(async function main() {
  const store = configureStore({
    reducer,
    middleware: (getDefaultMiddleware) =>
      getDefaultMiddleware({
        thunk: true,
        serializableCheck: false,
        immutableCheck: false,
      }),
  });
  await store.dispatch(initializeLookup());
  await store.dispatch(fetchUser());
  // Created once, outside render, so StrictMode doesn't create a second router and history listener.
  const router = createAppRouter();
  createRoot(document.getElementById("root"), rootErrorHandlers).render(
    <StrictMode>
      <Provider store={store}>
        <RoutedApp router={router} />
      </Provider>
    </StrictMode>,
  );
})();
