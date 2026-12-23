import React from "react";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { mockFetch } from "../../test/mockFetch";
import { createStore, renderAtUrl } from "../../test/renderApp";
import { questionnaireRoutes } from "../../test/fixtures/questionnaire";
import { cohortProfile } from "../../test/fixtures/api";
import CohortForm from "../CohortForm/CohortForm";
import DataLinkageForm from "../DataLinkageForm/DataLinkageForm";
import Information from "../Information/Information";

const name = "Plan + #1 50%.PDF";
const choose = (input, names = [name]) =>
  fireEvent.change(input, {
    target: { files: names.map((filename) => new File(["pdf"], filename)) },
  });

async function setup(Form, upload) {
  const api = mockFetch([["POST", /^\/api\/questionnaire\/upload\/1\/(\d)$/, upload], ...questionnaireRoutes]);
  const store = createStore({
    cohortIDReducer: 1,
    user: { id: 1, role: "CohortAdmin" },
  });
  const view = renderAtUrl(<Form sectionPicker={() => {}} />, {
    store,
    url: "/cedcd/cohort/questionnaire/1",
    path: "/cohort/questionnaire/:id",
  });
  if (Form === CohortForm) {
    await waitFor(() => expect(store.getState().cohortReducer.cohort_name).toBe("Alpha Cohort Study"));
  }
  return {
    ...view,
    api,
    input: view.container.querySelector('input[type="file"]'),
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
  window.history.replaceState(null, "", "/");
});

it.each(["", "/cedcd"])(
  "builds public profile file links at %s without corrupting names or external links",
  async (prefix) => {
    const profile = {
      ...cohortProfile,
      procedure_files: [name],
      attachments: {
        questionnaires: [{ type: 1, name }, ...cohortProfile.attachments.questionnaires],
        policies: [{ type: 1, name }],
      },
    };
    mockFetch([["GET", /^\/api\/cohort\/1$/, () => ({ status: 200, data: profile })]]);
    renderAtUrl(<Information />, { url: `${prefix}/cohort?id=1` });
    const links = await screen.findAllByText(name);
    expect(links).toHaveLength(3);
    for (const link of links) {
      expect(link).toHaveAttribute("href", `${prefix}/api/download/Plan%20%2B%20%231%2050%25.PDF`);
    }
    const url = cohortProfile.attachments.questionnaires[0].url;
    expect(screen.getByText(url)).toHaveAttribute("href", url);
  },
);

it("A waits for all files and saves the original names with encoded download links", async () => {
  let finish;
  const pending = new Promise((resolve) => {
    finish = resolve;
  });
  const { input, api, store } = await setup(CohortForm, () => pending);
  const names = [name, "Second.docx"];
  choose(input, names);
  expect(screen.getByRole("button", { name: "Save" })).toBeDisabled();
  expect(screen.getByRole("button", { name: "Save & Continue" })).toBeDisabled();
  expect(store.getState().cohortReducer.questionnaireFileName).toEqual([]);
  const request = api.calls.find((call) => call.url === "/cedcd/api/questionnaire/upload/1/0");
  expect(request.body.getAll("cohortFile").map((file) => file.name)).toEqual(names);
  finish({ status: 200 });
  const [link] = await screen.findAllByText(name);
  expect(link).toHaveAttribute("href", "/cedcd/api/download/Plan%20%2B%20%231%2050%25.PDF");
  expect(store.getState().cohortReducer.questionnaireFileName.map((file) => file.filename)).toEqual(names);
  expect(store.getState().unsavedChangesReducer).toBe(true);
  expect(screen.getByRole("button", { name: "Save" })).toBeEnabled();
});

it("A warns on a filename collision without recording the failed upload", async () => {
  const { input, store } = await setup(CohortForm, () => ({
    __status: 409,
    body: { status: 409 },
  }));
  choose(input);
  expect(await screen.findByRole("alert")).toHaveTextContent("Rename the file");
  expect(store.getState().cohortReducer.questionnaireFileName).toEqual([]);
  expect(input).toBeEnabled();
});

it("F preserves the existing reference after a failed upload and allows a PDF retry", async () => {
  let ok = false;
  const { input, api, store } = await setup(DataLinkageForm, () => ({
    status: ok ? 200 : 500,
  }));
  const previous = store.getState().dataLinkageReducer.dataFileName;
  choose(input);
  expect(await screen.findByRole("alert")).toHaveTextContent("upload failed");
  expect(store.getState().dataLinkageReducer.dataFileName).toEqual(previous);
  expect(input).toBeEnabled();
  ok = true;
  choose(input);
  expect(await screen.findByText(name)).toHaveAttribute("href", "/cedcd/api/download/Plan%20%2B%20%231%2050%25.PDF");
  expect(api.calls.at(-1).url).toBe("/cedcd/api/questionnaire/upload/1/5");
  expect(store.getState().dataLinkageReducer.dataFileName).toEqual({
    fileId: 0,
    fileCategory: 5,
    filename: name,
    status: 1,
  });
  expect(store.getState().unsavedChangesReducer).toBe(true);
});
