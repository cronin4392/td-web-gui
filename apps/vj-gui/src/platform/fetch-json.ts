export async function fetchJson<T>(url: string, accepts: (body: unknown) => body is T): Promise<T> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`GET ${url} -> ${res.status}`);
  const body: unknown = await res.json();
  if (!accepts(body)) throw new Error('response failed shape validation');
  return body;
}

export async function fetchJsonOr<T>(
  url: string,
  accepts: (body: unknown) => body is T,
  fallback: () => T,
  warning: string,
): Promise<T> {
  try {
    return await fetchJson(url, accepts);
  } catch (err) {
    console.warn(`[vj-gui] ${warning}`, err);
    return fallback();
  }
}
