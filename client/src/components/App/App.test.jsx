import React, { act } from "react";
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

it("cancels its tab timers and popstate listener on unmount", () => {
  vi.useFakeTimers();
  const consoleError = vi.spyOn(console, "error");
  try {
    const store = configureStore({ reducer });
    const { unmount } = render(
      <Provider store={store}>
        <MemoryRouter initialEntries={["/about"]}>
          <App />
        </MemoryRouter>
      </Provider>,
    );
    unmount();
    // React 18 no longer warns about updates after unmount, so check that nothing is left scheduled.
    act(() => {
      window.dispatchEvent(new PopStateEvent("popstate"));
    });
    expect(vi.getTimerCount()).toBe(0);
    act(() => {
      vi.advanceTimersByTime(500);
    });
    const messages = consoleError.mock.calls.map((args) => args.join(" "));
    expect(messages.filter((m) => /unmounted component/.test(m))).toEqual([]);
  } finally {
    consoleError.mockRestore();
    vi.useRealTimers();
  }
});
