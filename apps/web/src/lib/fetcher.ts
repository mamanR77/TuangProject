export async function safeFetch<T = unknown>(
  url: string,
  options?: RequestInit
): Promise<{ data: T | null; ok: boolean; error?: string }> {
  try {
    const res = await fetch(url, options);
    const text = await res.text();
    if (!text) return { data: null, ok: false, error: "Empty response" };
    const parsed = JSON.parse(text) as T;
    return { data: parsed, ok: res.ok, error: res.ok ? undefined : (parsed as { error?: string })?.error };
  } catch (err) {
    return { data: null, ok: false, error: err instanceof Error ? err.message : "Fetch error" };
  }
}
