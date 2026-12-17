import React, { useCallback, useMemo, useState } from "react";
import { EVENTS, Joyride } from "react-joyride";
import TourTooltip, { TourReadyContext } from "./TourTooltip";

// react-user-tour placed the tooltip flush with the start of the target and drew its arrow
// at the tooltip's left edge. Floating UI centers the arrow on the target, so pin it instead.
const arrowAtStart = {
  name: "arrow",
  fn: ({ placement }) =>
    /^(top|bottom)-start$/.test(placement) ? { data: { x: 0 } } : {},
};

const shiftX = (amount) => ({
  name: "horizontalOffset",
  fn: ({ x, y }) => ({ x: x + amount, y }),
});

// The old tour had no spotlight padding, a 15px white arrow touching the target, and a
// semi-transparent black backdrop that ignored clicks.
const options = {
  arrowBase: 30,
  arrowColor: "#fff",
  arrowSize: 15,
  arrowSpacing: 0,
  closeButtonAction: "skip",
  offset: 0,
  overlayClickAction: false,
  overlayColor: "rgba(0, 0, 0, 0.5)",
  skipBeacon: true,
  spotlightPadding: 0,
  spotlightRadius: 0,
  zIndex: 10000,
};

const styles = {
  floater: { filter: "none" },
};

const locale = { back: "Back", close: "Close", last: "Done", next: "Next" };

// Joyride only reserves room above the target for an exact "top" placement, so leave space
// for the 150px box and its arrow when scrolling to a "top-start" step.
const TOP_SCROLL_OFFSET = 150 + options.arrowSize + 20;

function toJoyrideStep({ horizontalOffset, ...step }) {
  return {
    ...step,
    ...(step.placement?.startsWith("top") && {
      scrollOffset: TOP_SCROLL_OFFSET,
    }),
    floatingOptions: {
      middleware: horizontalOffset
        ? [arrowAtStart, shiftX(horizontalOffset)]
        : [arrowAtStart],
    },
  };
}

export default function GuidedTour({ steps, run, stepIndex, onEvent }) {
  const joyrideSteps = useMemo(() => steps.map(toJoyrideStep), [steps]);
  // Joyride drops a Next/Back click made while it is still scrolling to a step, which leaves a
  // controlled tour stuck, so the buttons stay disabled until the step's tooltip event fires.
  const [readyIndex, setReadyIndex] = useState(null);
  const handleEvent = useCallback(
    (data, controls) => {
      if (data.type === EVENTS.TOOLTIP) setReadyIndex(data.index);
      else if (
        data.type === EVENTS.STEP_AFTER ||
        data.type === EVENTS.STEP_BEFORE ||
        data.type === EVENTS.TOUR_END
      )
        setReadyIndex(null);
      onEvent?.(data, controls);
    },
    [onEvent],
  );
  return (
    <TourReadyContext.Provider value={run && readyIndex === stepIndex}>
      <Joyride
        continuous
        run={run}
        stepIndex={stepIndex}
        steps={joyrideSteps}
        onEvent={handleEvent}
        options={options}
        styles={styles}
        locale={locale}
        scrollToFirstStep
        tooltipComponent={TourTooltip}
      />
    </TourReadyContext.Provider>
  );
}
