import React from "react";
import GuidedTour from "../GuidedTour";
import { tourMessageStyle, tourTitleStyle } from "../tourText";

const steps = [
  {
    target: "#summaryGridView",
    title: <div style={tourTitleStyle}>1 of 3</div>,
    content: (
      <div style={tourMessageStyle}>
        This table lists all the <b>participating cohorts,</b> which can be{" "}
        <b>sorted by cohort name or acronym.</b>
      </div>
    ),
    placement: "auto",
  },
  {
    target: "#inKeyword",
    title: <div style={tourTitleStyle}>2 of 3</div>,
    content: (
      <div style={tourMessageStyle}>
        You can also <b>search</b> for a specific cohort{" "}
        <b>by name or acronym.</b>
      </div>
    ),
    placement: "bottom-start",
  },
  {
    target: "#exportTblBtn",
    title: <div style={tourTitleStyle}>3 of 3</div>,
    content: (
      <div style={tourMessageStyle}>
        <b>Table data</b> can be <b>exported</b> in an <b>Excel</b> format. This
        is available on every table.
      </div>
    ),
    placement: "auto",
  },
];

export default function HomeTour(props) {
  return <GuidedTour steps={steps} {...props} />;
}
