import axios, { type AxiosError, type InternalAxiosRequestConfig } from "axios";
import { getAccessToken } from "./authStore";

export const GLOBB_BASE_URL =
  process.env.GLOBB_API_BASE_URL || "https://api.globbrecharge.com";

declare module "axios" {
  interface AxiosRequestConfig {
    skipAuth?: boolean;
    _retried?: boolean;
  }
}

const defaultHeaders = {
  "Content-Type": "application/json",
  Accept: "application/json",
};

const timeout = Number(process.env.GLOBB_API_TIMEOUT_MS || 30000);

function logGlobb(label: string, payload: Record<string, unknown>) {
  console.log(`[Globb API] ${label}`, payload);
}

function summarizeRequest(config?: InternalAxiosRequestConfig) {
  if (!config) return undefined;

  return {
    method: config.method?.toUpperCase(),
    url: config.url,
    baseURL: config.baseURL,
    skipAuth: config.skipAuth,
    _retried: config._retried,
    hasAuth: Boolean(config.headers?.Authorization),
  };
}

/** Plain client for /authentication — no Bearer header */
export const globbAuthClient = axios.create({
  baseURL: GLOBB_BASE_URL,
  headers: defaultHeaders,
  timeout,
});

globbAuthClient.interceptors.response.use(
  (response) => {
    logGlobb("auth response", {
      ...summarizeRequest(response.config),
      status: response.status,
      data: response.data,
    });
    return response;
  },
  (error: AxiosError) => {
    logGlobb("auth error", {
      message: error.message,
      code: error.code,
      ...summarizeRequest(error.config),
      status: error.response?.status,
      data: error.response?.data,
    });
    return Promise.reject(error);
  },
);

/** Authenticated Globb API client */
export const globbApi = axios.create({
  baseURL: GLOBB_BASE_URL,
  headers: defaultHeaders,
  timeout,
});

globbApi.interceptors.request.use(
  async (config: InternalAxiosRequestConfig) => {
    if (config.skipAuth) {
      logGlobb("request (skipAuth)", summarizeRequest(config) ?? {});
      return config;
    }

    const token = await getAccessToken();
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    } else {
      logGlobb("request (no token)", summarizeRequest(config) ?? {});
    }

    logGlobb("request", {
      ...summarizeRequest(config),
      data: config.data,
    });

    return config;
  },
);

globbApi.interceptors.response.use(
  (response) => {
    logGlobb("response", {
      ...summarizeRequest(response.config),
      status: response.status,
      statusText: response.statusText,
      data: response.data,
    });

    return response;
  },
  async (error: AxiosError) => {
    const config = error.config;

    logGlobb("error", {
      message: error.message,
      code: error.code,
      ...summarizeRequest(config),
      status: error.response?.status,
      statusText: error.response?.statusText,
      data: error.response?.data,
      headers: error.response?.headers,
    });

    if (!config || config.skipAuth || config._retried) {
      return Promise.reject(error);
    }

    if (error.response?.status === 401) {
      logGlobb("401 — refreshing auth and retrying", summarizeRequest(config) ?? {});

      config._retried = true;
      const { refreshGlobbAuth } = await import("./auth");

      try {
        await refreshGlobbAuth();
      } catch (refreshError) {
        logGlobb("auth refresh failed", {
          error:
            refreshError instanceof Error
              ? refreshError.message
              : refreshError,
        });
        return Promise.reject(error);
      }

      const token = await getAccessToken();
      logGlobb("auth refreshed", {
        hasToken: Boolean(token),
        tokenPreview: token ? `${token.slice(0, 12)}...` : null,
      });

      if (token) {
        config.headers.Authorization = `Bearer ${token}`;
      }

      return globbApi.request(config);
    }

    return Promise.reject(error);
  },
);
