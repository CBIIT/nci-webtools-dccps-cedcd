import { callProcedure } from "../../components/mysql.js";

function emptyComparison(res) {
  return res.json({ status: 200, data: { list: [], cohorts: [] } });
}

export function loadComparison(req, res, procedure, formatRows) {
  const input = req.body?.cohorts ?? [];
  // Keep support for comma-separated IDs as well as the UI's array.
  const ids = typeof input === "string" ? (input.trim() ? input.split(",").map((id) => id.trim()) : []) : input;
  if (!Array.isArray(ids) || !ids.every(isCohortId)) {
    return res.status(400).json({ status: 400, error: "Invalid cohort selection" });
  }
  if (!ids.length) return emptyComparison(res);

  callProcedure(procedure, [ids.join(",")], (results) => {
    const rows = results?.[0];
    if (!Array.isArray(rows)) {
      return res.status(500).json({ status: 500, error: "Could not load the comparison" });
    }
    if (!rows.length) return emptyComparison(res);
    res.json({ status: 200, data: formatRows(rows) });
  });
}

function isCohortId(id) {
  return (
    (typeof id === "number" || typeof id === "string") && /^[1-9]\d*$/.test(id) && Number.isSafeInteger(Number(id))
  );
}
