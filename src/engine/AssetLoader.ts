// Stub. Scene-scoped atlas loading arrives with the art tickets.

/** Fetch a JSON file from /data, relative to the page (works on GitHub Pages). */
export async function loadData<T>(path: string): Promise<T> {
  const res = await fetch(`./data/${path}`, { cache: 'no-cache' });
  if (!res.ok) throw new Error(`${path}: HTTP ${res.status}`);
  return (await res.json()) as T;
}
