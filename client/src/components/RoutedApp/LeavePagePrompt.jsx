import React, { useLayoutEffect } from "react";
import { useBlocker } from "react-router-dom";
import Button from "react-bootstrap/Button";
import Modal from "../controls/modal/modal";

// Replaces react-router 5's <Prompt> and the BrowserRouter getUserConfirmation modal.
// `shouldBlock` is a boolean or a useBlocker function ({ currentLocation, nextLocation }) => boolean;
// keep a function stable (useCallback). Locations are relative to the router basename.
// `confirmUnload` adds the browser's own prompt for reloads, tab closes and external links.
export default function LeavePagePrompt({ shouldBlock, message, confirmUnload = false }) {
  const blocker = useBlocker(shouldBlock);

  useLayoutEffect(() => {
    if (!confirmUnload) return;
    const onBeforeUnload = (event) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [confirmUnload]);

  return (
    <LeavePageDialog
      show={blocker.state === "blocked"}
      message={message}
      cancel={blocker.reset}
      confirm={blocker.proceed}
    />
  );
}

export function LeavePageDialog({ show, message, cancel, confirm }) {
  return (
    <Modal
      show={show}
      title={<span>Leaving Page</span>}
      body={message}
      footer={
        <div>
          <Button variant="secondary" className="col-lg-2 col-md-6" onClick={cancel}>
            Cancel
          </Button>
          <Button variant="primary" className="col-lg-2 col-md-6" onClick={confirm}>
            Confirm
          </Button>
        </div>
      }
    />
  );
}
