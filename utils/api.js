export async function getAuthHeaders() {
  return { "Content-Type": "application/json" };
}

export async function authenticatedFetch(url, options = {}) {
  return fetch(url, {
    ...options,
    credentials: "same-origin",
    headers: {
      ...(options.body ? { "Content-Type": "application/json" } : {}),
      ...options.headers,
    },
  });
}
