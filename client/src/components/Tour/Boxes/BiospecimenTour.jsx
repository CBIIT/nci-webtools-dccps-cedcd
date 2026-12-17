import React from "react";
import GuidedTour from "../GuidedTour";
import { tourMessageStyle, tourTitleStyle } from "../tourText";

const steps = [
  {
    target: "#filter-panel",
    title: <div style={tourTitleStyle}>Biospecimen Help</div>,
    content: (
      <div style={tourMessageStyle}>
        Starting with Gender, <b>specify one or more</b> participant
        characteristics from each category and select <b>cohorts,</b> then
        select <b>Submit</b> to proceed to a table of biospecimen counts across
        the selected cohorts.
      </div>
    ),
    placement: "top-start",
    horizontalOffset: 5,
  },
];

export default function BiospecimenTour(props) {
  return <GuidedTour steps={steps} {...props} />;
}
