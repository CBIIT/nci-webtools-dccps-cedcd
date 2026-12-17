import React, { createContext, useContext } from "react";

export const TourReadyContext = createContext(true);

// Reproduces the react-user-tour box: 350×150, close button top right, buttons bottom right.
const boxStyle = {
  position: "relative",
  width: 350,
  height: 150,
  backgroundColor: "#fff",
  color: "#494949",
  boxShadow: "0 6px 8px 0 rgba(0, 0, 0, 0.24)",
  textAlign: "left",
};

const closeStyle = {
  float: "right",
  paddingRight: 10,
  paddingTop: 10,
};

const buttonContainerStyle = {
  position: "absolute",
  bottom: 10,
  right: 0,
};

const buttonStyle = {
  width: 50,
  height: 30,
  backgroundColor: "#cbd1d4",
  color: "#494949",
  fontWeight: 700,
  display: "inline-block",
  textAlign: "center",
  padding: "5px 0 0",
  border: 0,
  borderRadius: 0,
  cursor: "pointer",
  float: "right",
  marginRight: 10,
  verticalAlign: "top",
};

function TourButton({ action, className, label }) {
  const ready = useContext(TourReadyContext);
  const {
    "aria-label": ariaLabel,
    "data-action": dataAction,
    onClick,
  } = action;
  return (
    <button
      type="button"
      className={className}
      style={buttonStyle}
      aria-label={ariaLabel}
      data-action={dataAction}
      disabled={!ready}
      onClick={onClick}
    >
      {label}
    </button>
  );
}

export default function TourTooltip({
  backProps,
  closeProps,
  primaryProps,
  index,
  isLastStep,
  step,
  tooltipProps,
}) {
  return (
    <div {...tooltipProps} className="cedcd-tour" style={boxStyle}>
      <span className="cedcd-tour-close" style={closeStyle}>
        <button
          type="button"
          className="btn btn-primary pull-right tour-close"
          aria-label={closeProps["aria-label"]}
          data-action={closeProps["data-action"]}
          onClick={closeProps.onClick}
        >
          X
        </button>
      </span>
      {step.title}
      {step.content}
      <div className="cedcd-tour-buttons" style={buttonContainerStyle}>
        <TourButton
          action={primaryProps}
          className={
            isLastStep ? "cedcd-tour-done-button" : "cedcd-tour-next-button"
          }
          label={isLastStep ? "Done" : "Next"}
        />
        {index > 0 && (
          <TourButton
            action={backProps}
            className="cedcd-tour-back-button"
            label="Back"
          />
        )}
      </div>
    </div>
  );
}
