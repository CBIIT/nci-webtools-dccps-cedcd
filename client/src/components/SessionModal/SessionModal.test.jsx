import React, { act } from "react";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { Provider } from "react-redux";
import SessionModal from "./SessionModal";
import { createStore } from "../../test/renderApp";
import { mockFetch } from "../../test/mockFetch";
import { failOnConsoleError } from "../../test/failOnConsoleError";

// The warning shows while the floor of the remaining seconds is 60, so expire just past 61 seconds:
// the dialog opens after 1 second and closing it later doesn't reopen it within the same second.
function renderModal() {
  const store = createStore({ user: { name: "Test User", expires: Date.now() + 61_050 } });
  render(
    <Provider store={store}>
      <SessionModal />
    </Provider>,
  );
  return store;
}

// Lets the 100 ms timer and the react-bootstrap fade transition run, and settles fetch promises.
const advance = (ms) => act(() => vi.advanceTimersByTimeAsync(ms));

describe("SessionModal", () => {
  failOnConsoleError();

  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("warns 60 seconds before the session expires and closes with the Close button", async () => {
    mockFetch();
    renderModal();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

    await advance(1000);
    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByText("Warning: Session Timeout")).toBeInTheDocument();
    expect(dialog).toHaveTextContent(/Your session will expire in 01:00/);

    fireEvent.click(within(dialog).getByRole("button", { name: "Close" }));
    await advance(500);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("extends the session and closes", async () => {
    const { calls } = mockFetch([
      ["GET", /^\/api\/update-session$/, () => ({ user: { name: "Test User", expires: Date.now() + 3_600_000 } })],
    ]);
    const store = renderModal();
    await advance(1000);

    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Extend My Session" }));
    await advance(500);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(calls.map((call) => call.path)).toContain("/api/update-session");
    expect(store.getState().user.expires).toBeGreaterThan(Date.now() + 3_000_000);
  });
});
