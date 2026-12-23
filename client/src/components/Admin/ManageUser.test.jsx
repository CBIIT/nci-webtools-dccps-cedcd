import { fireEvent, screen } from "@testing-library/react";
import { mockFetch } from "../../test/mockFetch";
import { renderApp } from "../../test/renderApp";
import { systemAdmin } from "../../test/fixtures/admin";
import { systemAdminQuestionnaireRoutes } from "../../test/fixtures/questionnaire";

afterEach(() => vi.unstubAllGlobals());

it("resets both user summaries when a search on page two has no matches", async () => {
  const list = Array.from({ length: 16 }, (_, id) => ({
    id: id + 1, name: `Owner ${id}`, email: `owner${id}@example.org`, active_status: "Y",
  }));
  mockFetch([systemAdmin, ["POST", /^\/api\/managecohort\/adminuserlist$/, () => ({ data: { list } })]]);
  await renderApp("/admin/manageuser");
  fireEvent.click((await screen.findAllByRole("button", { name: "next" }))[0]);
  expect(screen.getAllByText("Viewing 16-16 of 16")).toHaveLength(2);
  fireEvent.click(screen.getAllByRole("button", { name: "View All" })[0]);
  expect(screen.getAllByText("Viewing 1-16 of 16")).toHaveLength(2);
  fireEvent.click(screen.getAllByRole("button", { name: "View Less" })[0]);
  expect(screen.getAllByText("Viewing 16-16 of 16")).toHaveLength(2);
  const search = screen.getByPlaceholderText(/Search User Name or Email/);
  fireEvent.change(search, { target: { value: "missing" } });
  expect(screen.getByText("Nothing to display")).toBeVisible();
  expect(screen.getAllByText("Viewing 0-0 of 0")).toHaveLength(2);
  fireEvent.change(search, { target: { value: "" } });
  expect(screen.getAllByText("Viewing 1-15 of 16")).toHaveLength(2);
  expect(screen.getAllByRole("link", { name: "Edit" })).toHaveLength(15);
});

it("clears stale cohort counts and restores them when the search is cleared", async () => {
  mockFetch(systemAdminQuestionnaireRoutes);
  await renderApp("/admin/managecohort");
  expect(await screen.findAllByText("Viewing 1-2 of 2")).toHaveLength(2);
  const search = screen.getByPlaceholderText(/Search with key word/);
  fireEvent.change(search, { target: { value: "missing" } });
  expect(screen.getAllByText("Viewing 0-0 of 0")).toHaveLength(2);
  fireEvent.change(search, { target: { value: "Alpha" } });
  expect(screen.getAllByText("Viewing 1-1 of 1")).toHaveLength(2);
});

it.each([
  ["cohort", /Search with key word/],
  ["user", /Search User Name or Email/],
])("keeps a %s search typed before the list arrives", async (kind, placeholder) => {
  let resolveList;
  const pending = new Promise((resolve) => { resolveList = resolve; });
  mockFetch([
    ["POST", new RegExp(`^/api/managecohort/admin${kind}list$`), () => pending],
    ...systemAdminQuestionnaireRoutes,
  ]);
  await renderApp("/admin/manage" + kind);
  fireEvent.change(screen.getByPlaceholderText(placeholder), { target: { value: "Alpha" } });
  const list = ["Alpha", "Beta"].map((name, id) => ({
    id: id + 1, name, acronym: name, email: name + "@example.org", active_status: "Y", status: "draft",
  }));
  resolveList({ data: { list, total: list.length } });
  expect(await screen.findAllByText("Viewing 1-1 of 1")).toHaveLength(2);
  expect(screen.queryByText("Beta")).toBeNull();
});
