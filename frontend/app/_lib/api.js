// Thin client for the FastAPI backend.

export const API_BASE = (process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000").replace(/\/$/, "");

export class ServiceError extends Error {
  constructor(message, { offline = false, status = 0 } = {}) {
    super(message);
    this.offline = offline;
    this.status = status;
  }
}

async function request(path, { method = "GET", body, timeoutMs = 10000, signal } = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort("timeout"), timeoutMs);
  signal?.addEventListener("abort", () => controller.abort("cancelled"), { once: true });
  let response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      method,
      headers: body ? { "Content-Type": "application/json" } : undefined,
      body: body ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    });
  } catch {
    const reason = controller.signal.reason;
    if (reason === "timeout") {
      throw new ServiceError("The scene service took too long to answer. Try again in a moment.");
    }
    if (reason === "cancelled") throw new ServiceError("Cancelled.");
    throw new ServiceError(
      "I cannot reach the SceneVoice service. Make sure the backend is running on port 8000.",
      { offline: true }
    );
  } finally {
    clearTimeout(timer);
  }
  if (!response.ok) {
    let detail = `The scene service returned an error (${response.status}).`;
    try {
      const data = await response.json();
      if (typeof data.detail === "string") detail = data.detail;
    } catch {
      // keep generic message
    }
    throw new ServiceError(detail, { status: response.status });
  }
  return response.json();
}

export function analyze({ image, tasks, signal, timeoutMs = 90000 }) {
  return request("/analyze", { method: "POST", body: { image, tasks }, timeoutMs, signal });
}

export function fetchHealth() {
  return request("/health", { timeoutMs: 4000 });
}

export function sendFeedback(scanId, helpful) {
  return request("/feedback", { method: "POST", body: { scan_id: scanId, helpful }, timeoutMs: 5000 });
}

export function fetchStats() {
  return request("/stats", { timeoutMs: 5000 });
}
