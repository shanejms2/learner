type ErrorPayload = {
  detail?: unknown;
  message?: unknown;
};

function looksLikeHtml(text: string): boolean {
  return /<\/?[a-z][\s\S]*>/i.test(text) || text.includes("<!DOCTYPE html");
}

function detailToString(value: unknown): string | null {
  if (typeof value === "string") {
    return value;
  }
  if (Array.isArray(value)) {
    return value
      .map((item) =>
        typeof item === "object" && item && "msg" in item
          ? String((item as { msg: unknown }).msg)
          : null
      )
      .filter(Boolean)
      .join(", ");
  }
  return null;
}

export async function apiErrorMessage(
  res: Response,
  fallback = "Something went wrong. Please try again."
): Promise<string> {
  const contentType = res.headers.get("content-type") ?? "";

  if (contentType.includes("application/json")) {
    try {
      const payload = (await res.json()) as ErrorPayload;
      const detail =
        detailToString(payload.detail) ?? detailToString(payload.message);
      if (detail) {
        return detail;
      }
    } catch {
      return fallback;
    }
  }

  const text = await res.text();
  const trimmed = text.trim();
  if (!trimmed || looksLikeHtml(trimmed)) {
    if (res.status === 502 || res.status === 503 || res.status === 504) {
      return "The server is temporarily unavailable. Please try again in a minute.";
    }
    return fallback;
  }

  return trimmed.length > 240 ? `${trimmed.slice(0, 240)}...` : trimmed;
}
