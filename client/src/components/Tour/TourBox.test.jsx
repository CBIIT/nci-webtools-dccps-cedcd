import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import TourBox from "./TourBox";

function renderSelectPage() {
  return render(
    <div id="tourable">
      <ul>
        <TourBox currTab={1} />
      </ul>
      <div id="filter-panel">filters</div>
      <div id="compareButton">compare</div>
      <div id="cohortGridView">cohorts</div>
    </div>,
  );
}

const openHelp = (container) =>
  fireEvent.click(container.querySelector(".fa-question-circle"));
const button = (name) => screen.findByRole("button", { name });

async function waitForStep(title) {
  expect(await screen.findByText(title)).toBeInTheDocument();
  // Buttons stay disabled until Joyride has finished showing the step.
  await waitFor(() =>
    expect(screen.getByRole("button", { name: /Next|Done/ })).toBeEnabled(),
  );
}

describe("TourBox", () => {
  it("opens the help tour and moves between steps", async () => {
    const { container } = renderSelectPage();
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();

    await openHelp(container);
    await waitForStep("1 of 3");
    expect(
      screen.queryByRole("button", { name: "Back" }),
    ).not.toBeInTheDocument();

    fireEvent.click(await button("Next"));
    await waitForStep("2 of 3");
    expect(screen.getByText(/to compare Cohort Details/)).toBeInTheDocument();

    fireEvent.click(await button("Back"));
    await waitForStep("1 of 3");

    fireEvent.click(await button("Close"));
    await waitFor(() =>
      expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument(),
    );

    await openHelp(container);
    await waitForStep("1 of 3");
  });

  it("ends the tour after the last step", async () => {
    const { container } = render(
      <div id="tourable">
        <ul>
          <TourBox currTab={2} />
        </ul>
        <div id="filter-panel">filters</div>
      </div>,
    );

    await openHelp(container);
    await waitForStep("Enrollment Help");
    fireEvent.click(await button("Done"));
    await waitFor(() =>
      expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument(),
    );
  });

  it("does nothing on pages without a tour", async () => {
    const { container } = render(
      <ul>
        <TourBox currTab={1} />
      </ul>,
    );
    await openHelp(container);
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  });
});
