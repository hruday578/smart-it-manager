// All communication with the FastAPI backend goes through this one file.
const BASE = (import.meta.env.VITE_API_URL || "http://localhost:8000").replace(/\/$/, "");

export class ApiError extends Error {
  constructor(message, { status = 0, fieldErrors = {} } = {}) {
    super(message);
    this.status = status;
    this.fieldErrors = fieldErrors; // { fieldName: "message" } from the backend validation
  }
}

async function request(path, { method = "GET", body, params } = {}) {
  const url = new URL(BASE + path);
  Object.entries(params || {}).forEach(([key, value]) => {
    if (value !== "" && value !== null && value !== undefined) url.searchParams.set(key, value);
  });

  let response;
  try {
    response = await fetch(url, {
      method,
      headers: body ? { "Content-Type": "application/json" } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError(`Cannot reach the server at ${BASE}. Is the backend running?`);
  }

  const text = await response.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    /* not JSON */
  }

  if (!response.ok) {
    const err = data?.error;
    const fieldErrors = {};
    (err?.details || []).forEach((d) => {
      if (d.field) fieldErrors[d.field] = d.message;
    });
    throw new ApiError(err?.message || `Request failed (${response.status})`, {
      status: response.status,
      fieldErrors,
    });
  }
  return data;
}

export const api = {
  dashboard: {
    summary: () => request("/dashboard/summary"),
    expenses: () => request("/dashboard/expenses"),
    upcoming: (days = 30) => request("/dashboard/upcoming-renewals", { params: { days } }),
  },
  employees: {
    list: (params) => request("/employees", { params }),
    get: (id) => request(`/employees/${id}`),
    create: (body) => request("/employees", { method: "POST", body }),
    update: (id, body) => request(`/employees/${id}`, { method: "PATCH", body }),
  },
  assets: {
    list: (params) => request("/assets", { params }),
    get: (id) => request(`/assets/${id}`),
    create: (body) => request("/assets", { method: "POST", body }),
    update: (id, body) => request(`/assets/${id}`, { method: "PATCH", body }),
    assign: (id, employeeId) =>
      request(`/assets/${id}/assign`, { method: "POST", body: { employee_id: Number(employeeId) } }),
    unassign: (id) => request(`/assets/${id}/unassign`, { method: "POST" }),
  },
  subscriptions: {
    list: (params) => request("/subscriptions", { params }),
    get: (id) => request(`/subscriptions/${id}`),
    create: (body) => request("/subscriptions", { method: "POST", body }),
    update: (id, body) => request(`/subscriptions/${id}`, { method: "PATCH", body }),
    renew: (id) => request(`/subscriptions/${id}/renew`, { method: "POST" }),
  },
};
