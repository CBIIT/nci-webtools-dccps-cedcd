import React, { useState } from "react";
import { createBrowserRouter, RouterProvider } from "react-router-dom";
import App from "../App/App";
import { getBasename } from "../../basename";
import RouteError from "./RouteError";

// A single splat route: MainContent renders the page routes with <Routes>. A data router is needed
// for useBlocker (the questionnaire's leave-page prompt, see LeavePagePrompt). RouteError is shown if
// a page throws while rendering.
export const routes = [{ path: "*", element: <App />, errorElement: <RouteError /> }];

export function createAppRouter() {
  return createBrowserRouter(routes, { basename: getBasename() || "/" });
}

export default function RoutedApp({ router: routerProp }) {
  const [router] = useState(() => routerProp || createAppRouter());
  return <RouterProvider router={router} />;
}
