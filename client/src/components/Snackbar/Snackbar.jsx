import React, { useEffect, useRef, useState } from "react";
import Toast from "react-bootstrap/Toast";
import ToastContainer from "react-bootstrap/ToastContainer";
import "./Snackbar.scss";

export const AUTO_HIDE_DURATION = 4000;

const variants = { success: "success", error: "danger", warning: "warning", info: "info" };

// Material Design icons (Apache-2.0), the same ones the MUI Alert showed.
const iconPaths = {
  success:
    "M20,12A8,8 0 0,1 12,20A8,8 0 0,1 4,12A8,8 0 0,1 12,4C12.76,4 13.5,4.11 14.2, 4.31L15.77,2.74C14.61,2.26 13.34,2 12,2A10,10 0 0,0 2,12A10,10 0 0,0 12,22A10,10 0 0,0 22,12M7.91,10.08L6.5,11.5L11,16L21,6L19.59,4.58L11,13.17L7.91,10.08Z",
  warning: "M12 5.99L19.53 19H4.47L12 5.99M12 2L1 21h22L12 2zm1 14h-2v2h2v-2zm0-6h-2v4h2v-4z",
  error:
    "M11 15h2v2h-2zm0-8h2v6h-2zm.99-5C6.47 2 2 6.48 2 12s4.47 10 9.99 10C17.52 22 22 17.52 22 12S17.52 2 11.99 2zM12 20c-4.42 0-8-3.58-8-8s3.58-8 8-8 8 3.58 8 8-3.58 8-8 8z",
  info: "M11,9H13V7H11M12,20C7.59,20 4,16.41 4,12C4,7.59 7.59,4 12,4C16.41,4 20,7.59 20,12C20,16.41 16.41,20 12,20M12,2A10,10 0 0,0 2,12A10,10 0 0,0 12,22A10,10 0 0,0 22,12A10,10 0 0,0 12,2M11,17H13V11H11V17Z",
};
const closePath = "M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z";

const Icon = ({ path, className }) => (
  <svg className={className} viewBox="0 0 24 24" focusable="false" aria-hidden="true">
    <path d={path} fill="currentColor" />
  </svg>
);

/**
 * A snackbar at the bottom center of the viewport. It hides itself after 4 seconds, when the close
 * button is pressed, or on a click outside it, then calls `changeMessage(false)` so the caller
 * can unmount it and show it again on the next save.
 */
const Messenger = ({ open = true, message, severity = "success", changeMessage }) => {
  const [show, setShow] = useState(open);
  const toastRef = useRef(null);
  const changeMessageRef = useRef(changeMessage);
  changeMessageRef.current = changeMessage;

  useEffect(() => setShow(open), [open]);

  // Click-away dismissal, as the MUI Snackbar did. Listening starts after the click that opened it.
  useEffect(() => {
    if (!show) return undefined;
    const handleClickAway = (event) => {
      if (toastRef.current && !toastRef.current.contains(event.target)) setShow(false);
    };
    const timer = setTimeout(() => {
      document.addEventListener("click", handleClickAway);
      document.addEventListener("touchend", handleClickAway);
    });
    return () => {
      clearTimeout(timer);
      document.removeEventListener("click", handleClickAway);
      document.removeEventListener("touchend", handleClickAway);
    };
  }, [show]);

  const severityKey = variants[severity] ? severity : "success";
  const variant = variants[severityKey];

  return (
    <div className="col-md-8">
      <ToastContainer containerPosition="fixed" className="cedcd-snackbar-container">
        <Toast
          ref={toastRef}
          show={show}
          autohide
          delay={AUTO_HIDE_DURATION}
          onClose={() => setShow(false)}
          onExited={() => changeMessageRef.current?.(false)}
          className={`cedcd-snackbar text-bg-${variant}`}>
          <div className="cedcd-snackbar__content">
            <Icon className="cedcd-snackbar__icon" path={iconPaths[severityKey]} />
            <div className="cedcd-snackbar__message">{message}</div>
            <div className="cedcd-snackbar__action">
              <button type="button" className="cedcd-snackbar__close" aria-label="Close" onClick={() => setShow(false)}>
                <Icon path={closePath} />
              </button>
            </div>
          </div>
        </Toast>
      </ToastContainer>
    </div>
  );
};

export default Messenger;
