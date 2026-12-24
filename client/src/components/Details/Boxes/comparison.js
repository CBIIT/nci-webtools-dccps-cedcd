export async function loadComparison(tab, cohorts, expandedBlocks = 1) {
  const response = await fetch(`./api/cohort/details/${tab}`, {
    method: "POST",
    body: JSON.stringify({ cohorts }),
    headers: { "Content-Type": "application/json" },
  });
  if (!response.ok) throw new Error("Comparison request failed");

  const { status, data } = await response.json();
  if (status !== 200 || !Array.isArray(data?.list) || !Array.isArray(data.cohorts)) {
    throw new Error("Invalid comparison response");
  }

  let block = 0;
  const list = data.list.map((row) => {
    const heading = row.type === "block";
    if (heading) block++;
    return { ...row, cls: heading || (block <= expandedBlocks && row.parent_pos === undefined) };
  });
  return { list, cohorts: data.cohorts, empty: data.cohorts.length === 0 };
}

export function comparisonExportTitle() {
  return `Cohort Data Export Generated from the CEDCD Website (${location.hostname})`;
}
