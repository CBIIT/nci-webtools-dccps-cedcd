import React, { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { configureStore } from "@reduxjs/toolkit";
import { Provider } from "react-redux";
import reducer from "./reducers";
import { initializeLookup } from "./reducers/lookupReducer";
import { fetchUser } from "./reducers/user";
import RoutedApp from "./components/RoutedApp/RoutedApp";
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
  createRoot(document.getElementById("root")).render(
    <StrictMode>
      <Provider store={store}>
        <RoutedApp />
      </Provider>
    </StrictMode>,
  );
})();
