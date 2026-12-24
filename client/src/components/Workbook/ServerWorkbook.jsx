import React, { useState } from "react";
import { postJSON } from "../../services/query";
import Messenger from "../Snackbar/Snackbar";
import Workbook from "./Workbook";

// Server exports contain a data sheet and a Criteria sheet. Comparison exports are built locally.
export default function ServerWorkbook({ route, body, sheet, children }) {
  const [status, setStatus] = useState("idle");

  async function load(next) {
    if (status === "loading") return;
    setStatus("loading");
    try {
      const result = await postJSON(`./api/export/${route}`, body);
      const data = result?.data;
      const table = data?.list?.[sheet];
      const rows = sheet === "Enrollment_Counts" ? table?.sections : table?.rows;
      if (
        result?.status !== 200 ||
        !data?.filename ||
        !Array.isArray(table?.header) ||
        !Array.isArray(rows) ||
        !Array.isArray(data.list.Criteria?.header)
      ) {
        throw new Error("Invalid export response");
      }
      next(data);
      setStatus("idle");
    } catch {
      setStatus("failed");
    }
  }

  return (
    <>
      <Workbook
        dataSource={load}
        element={
          <button type="button" id="exportTblBtn" className="anchor-button" disabled={status === "loading"}>
            Export Table <i className="fas fa-file-export"></i>
          </button>
        }>
        <Workbook.Sheet name={sheet}>{children}</Workbook.Sheet>
        <Workbook.Sheet name="Criteria" />
      </Workbook>
      {status === "failed" && (
        <Messenger
          severity="error"
          message="Unable to export the table. Please try again."
          changeMessage={() => setStatus("idle")}
        />
      )}
    </>
  );
}
