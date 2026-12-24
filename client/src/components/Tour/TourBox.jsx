import React, { Component } from "react";
import { ACTIONS, EVENTS } from "react-joyride";
import DetailsTour from "./Boxes/DetailsTour";
import EnrollmentTour from "./Boxes/EnrollmentTour";
import CancerTour from "./Boxes/CancerTour";
import BiospecimenTour from "./Boxes/BiospecimenTour";

// Match NavBar's tab IDs. Home (0) has no tour.
const tours = {
  1: DetailsTour,
  2: EnrollmentTour,
  3: CancerTour,
  4: BiospecimenTour,
};

class TourBox extends Component {
  state = {
    run: false,
    stepIndex: 0,
  };

  componentDidUpdate(prevProps) {
    if (prevProps.currTab !== this.props.currTab && this.state.run) {
      this.closeTour();
    }
  }

  showHelp = () => {
    if (document.getElementById("tourable")) {
      this.setState({ run: true, stepIndex: 0 });
    }
  };

  closeTour = () => {
    this.setState({ run: false, stepIndex: 0 });
  };

  handleEvent = ({ action, index, size, type }) => {
    if (
      type === EVENTS.TOUR_END ||
      (type === EVENTS.STEP_AFTER && action === ACTIONS.CLOSE)
    ) {
      this.closeTour();
    } else if (type === EVENTS.STEP_AFTER || type === EVENTS.TARGET_NOT_FOUND) {
      const stepIndex = index + (action === ACTIONS.PREV ? -1 : 1);
      if (stepIndex < 0 || stepIndex >= size) {
        this.closeTour();
      } else {
        this.setState({ stepIndex });
      }
    }
  };

  render() {
    const Tour = tours[this.props.currTab];
    return (
      <li>
        <a onClick={this.showHelp}>
          <i className="fas fa-question-circle"></i>
        </a>
        {Tour && (
          <Tour
            run={this.state.run}
            stepIndex={this.state.stepIndex}
            onEvent={this.handleEvent}
          />
        )}
      </li>
    );
  }
}

export default TourBox;
