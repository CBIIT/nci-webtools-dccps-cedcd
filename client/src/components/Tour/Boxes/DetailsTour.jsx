import React from "react";
import GuidedTour from "../GuidedTour";
import { tourMessageStyle, tourTitleStyle } from "../tourText";

const steps = [
  {
    target: "#filter-panel",
    title: <div style={tourTitleStyle}>1 of 3</div>,
    content: (
      <div style={tourMessageStyle}>
        <b>Filter</b> the list of cohorts by applying a set of{" "}
        <b>specific criteria.</b> Each <b>category</b> can be{" "}
        <b>expanded by clicking on the subject header.</b> After a selections
        are made, select <b>Apply Criteria,</b> to see the list of cohorts that
        match to the selections.
      </div>
    ),
    placement: "top-start",
  },
  {
    target: "#cohortGridView",
    title: <div style={tourTitleStyle}>2 of 3</div>,
    content: (
      <div style={tourMessageStyle}>
        <b>Select one or more</b> cohorts <b>to compare Cohort Details</b>{" "}
        across cohorts.{" "}
      </div>
    ),
    placement: "top-start",
  },
  {
    target: "#compareButton",
    title: <div style={tourTitleStyle}>3 of 3</div>,
    content: (
      <div style={tourMessageStyle}>
        Select <b>Submit</b> to see the detail information available.
      </div>
    ),
    placement: "top-start",
  },
];

export default function DetailsTour(props) {
  return <GuidedTour steps={steps} {...props} />;
}
