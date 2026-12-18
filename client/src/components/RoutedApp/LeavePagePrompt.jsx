import React, { useEffect } from "react";
import { useBlocker } from "react-router-dom";
import Button from "react-bootstrap/Button";
import Modal from "../controls/modal/modal";

// Replaces react-router 5's <Prompt> and the BrowserRouter getUserConfirmation modal.
// `shouldBlock` is a boolean or a useBlocker function ({ currentLocation, nextLocation }) => boolean;
// keep a function stable (useCallback). Locations are relative to the router basename.
// `confirmUnload` adds the browser's own prompt for reloads, tab closes and external links.
export default function LeavePagePrompt({ shouldBlock, message, confirmUnload = false }) {
  const blocker = useBlocker(shouldBlock);

  useEffect(() => {
    if (!confirmUnload) return;
    const onBeforeUnload = (event) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [confirmUnload]);

  return (
    <Modal
      show={blocker.state === "blocked"}
      title={<span>Leaving Page</span>}
      body={message}
      footer={
        <div>
          <Button variant="secondary" className="col-lg-2 col-md-6" onClick={() => blocker.reset?.()}>
            Cancel
          </Button>
          <Button variant="primary" className="col-lg-2 col-md-6" onClick={() => blocker.proceed?.()}>
            Confirm
          </Button>
        </div>
      }
    />
  );
}
