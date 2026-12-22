import type { FeedResponse, RefreshResponse } from "./types";

const API_BASE = "/functions/v1/app";

export class ApiError extends Error {
  code: string;
  status: number;
  constructor(message: string, code = "request_failed", status = 0) {
    super(message);
    this.name = "ApiError";
    this.code = code;
    this.status = status;
  }
}

async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      ...init,
      headers: { Accept: "application/json", ...(init?.headers || {}) },
      credentials: "same-origin",
    });
  } catch (error) {
    if ((error as Error)?.name === "AbortError") throw error;
    throw new ApiError("无法连接站点数据服务，请检查网络后重试。", "network_error");
  }

  const text = await response.text();
  let payload: unknown = null;
  try {
    payload = text ? JSON.parse(text) : null;
  } catch {
    throw new ApiError("站点数据服务返回了无法识别的内容，请稍后重试。", "invalid_response", response.status);
  }

  if (!response.ok) {
    const record = (payload || {}) as Record<string, unknown>;
    const message =
      typeof record.message === "string" && record.message
        ? record.message
        : response.status === 401 || response.status === 403
          ? "当前无法访问数据服务，请确认站点访问权限。"
          : "数据服务暂时不可用，请稍后重试。";
    throw new ApiError(message, typeof record.error === "string" ? record.error : "request_failed", response.status);
  }
  if (!payload || typeof payload !== "object") {
    throw new ApiError("数据服务返回为空，请稍后重试。", "empty_response", response.status);
  }
  return payload as T;
}

function validateFeed(data: FeedResponse): FeedResponse {
  if (data.ok !== true || !data.schedule || !Array.isArray(data.history) || !Array.isArray(data.runs)) {
    throw new ApiError("数据服务返回格式异常，请稍后重试。", "invalid_feed");
  }
  return data;
}

async function fetchStaticFeed(signal?: AbortSignal): Promise<FeedResponse> {
  let response: Response;
  const url = `${import.meta.env.BASE_URL}data/feed.json`;
  try {
    response = await fetch(url, { method: "GET", signal, cache: "no-store" });
  } catch (error) {
    if ((error as Error)?.name === "AbortError") throw error;
    throw new ApiError("无法读取静态快照。", "static_unavailable");
  }
  if (!response.ok) throw new ApiError("无法读取静态快照。", "static_unavailable", response.status);
  const data = validateFeed((await response.json()) as FeedResponse);
  return { ...data, mode: "static" };
}

export async function fetchFeed(signal?: AbortSignal): Promise<FeedResponse> {
  if (import.meta.env.VITE_STATIC_ONLY === "true") {
    return fetchStaticFeed(signal);
  }
  try {
    const data = validateFeed(await requestJson<FeedResponse>("/api/feed", { method: "GET", signal }));
    return { ...data, mode: "live" };
  } catch (error) {
    if ((error as Error)?.name === "AbortError") throw error;
    try {
      return await fetchStaticFeed(signal);
    } catch {
      throw error;
    }
  }
}

export async function refreshFeed(): Promise<RefreshResponse> {
  const data = await requestJson<RefreshResponse>("/api/refresh?source=manual", { method: "POST" });
  if (typeof data.ok !== "boolean") {
    throw new ApiError("更新接口返回格式异常，请稍后重试。", "invalid_refresh");
  }
  return data;
}
