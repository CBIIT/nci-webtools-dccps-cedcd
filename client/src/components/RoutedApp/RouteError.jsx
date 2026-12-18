import React from "react";
import { useRouteError } from "react-router-dom";
import { withBasename } from "../../basename";

// The router's error element: replaces React Router's developer error page when a page throws while
// rendering. The error itself is logged by the root onCaughtError handler (src/reportError.js).
export default function RouteError() {
  useRouteError();
  return (
    <div role="alert">
      <h1 className="welcome pg-title">Something Went Wrong</h1>
      <p className="welcome">An unexpected error occurred while showing this page.</p>
      <p className="welcome">
        <a href={withBasename("/home")}>Return to the home page.</a>
      </p>
    </div>
  );
}
