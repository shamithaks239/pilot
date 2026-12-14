import { API_URL } from "./config";

let baseUrl = API_URL;

export function getBaseUrl() {
  return baseUrl;
}

export function setBaseUrl(value) {
  let v = value.trim().replace(/\/+$/, "");
  if (!v.startsWith("http")) v = "http://" + v;
  if (!/:\d+$/.test(v)) v = v + ":8000";
  baseUrl = v;
}

async function request(path, options = {}, timeoutMs = 15000) {
  // Stop waiting if the server takes too long
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
      const res = await fetch(`${baseUrl}${path}`, {
      ...options,
      headers: { "Content-Type": "application/json" },
      signal: controller.signal,
    });

    let data = null;
    try {
      data = await res.json();
    } catch (e) {
      // the server sent no JSON; ignore
    }

    if (!res.ok) {
      const detail = data && data.detail ? data.detail : `Server error ${res.status}`;
      throw new Error(typeof detail === "string" ? detail : "Request failed");
    }
    return data;
  } catch (e) {
    if (e.name === "AbortError") {
      throw new Error("The server took too long to answer. Is Ollama running?");
    }
    if (String(e.message).includes("Network request failed")) {
      throw new Error("Cannot reach the server. Check the hotspot, the IP in config.js, and that uvicorn is running.");
    }
    throw e;
  } finally {
    clearTimeout(timer);
  }
}

export const getHealth = () => request("/api/health");
export const getPlan = (date) => request(`/api/plan?date=${date}`);
export const getExplain = (date) => request(`/api/plan/explain?date=${date}`, {}, 60000);
export const syncMessages = () => request("/api/sync", { method: "POST" }, 240000);
export const getInbox = () => request("/api/inbox");
export const addCommitment = (text) =>
  request("/api/commitments", { method: "POST", body: JSON.stringify({ text }) }, 120000);
export const deleteCommitment = (id) =>
  request(`/api/commitments/${encodeURIComponent(id)}`, { method: "DELETE" });
export const resetAdded = () => request("/api/reset", { method: "POST" });