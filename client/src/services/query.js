export async function postJSON(url, body) {
  const response = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!response.ok) throw new Error(`POST ${url} failed with HTTP ${response.status}`);
  return response.json();
}

// These endpoints can return HTTP 200 with a failure in the response body.
export async function saveQuestionnaireSection(url, body) {
  const result = await postJSON(url, body);
  if (result?.status !== 200) throw new Error("Questionnaire update failed");
  return result;
}
