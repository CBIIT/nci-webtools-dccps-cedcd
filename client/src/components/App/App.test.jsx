import React from "react";
import { render, screen } from "@testing-library/react";
import { Provider } from "react-redux";
import { MemoryRouter } from "react-router-dom";
import { configureStore } from "@reduxjs/toolkit";
import reducer from "../../reducers";
import App from "./App";

beforeEach(() => {
  vi.stubGlobal(
    "fetch",
    vi.fn(() => Promise.resolve({ ok: true, json: () => Promise.resolve({}) })),
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
});

it("renders without crashing", () => {
  const store = configureStore({ reducer });
  render(
    <Provider store={store}>
      <MemoryRouter initialEntries={["/about"]}>
        <App />
      </MemoryRouter>
    </Provider>,
  );
  expect(screen.getAllByAltText("Cancer Epidemiology Descriptive Cohort Database").length).toBeGreaterThan(0);
});
