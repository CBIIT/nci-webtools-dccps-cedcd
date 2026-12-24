import React from "react";
import GuidedTour from "../GuidedTour";
import { tourMessageStyle, tourTitleStyle } from "../tourText";

const steps = [
  {
    target: "#filter-panel",
    title: <div style={tourTitleStyle}>Biospecimen Help</div>,
    content: (
      <div style={tourMessageStyle}>
        Choose a <b>Specimen Type</b>, a <b>Cancer Type</b> and one or more
        <b> cohorts</b>. Select <b>Submit</b> to compare biospecimen counts
        across the selected cohorts.
      </div>
    ),
    placement: "top-start",
    horizontalOffset: 5,
  },
];

export default function BiospecimenTour(props) {
  return <GuidedTour steps={steps} {...props} />;
}
