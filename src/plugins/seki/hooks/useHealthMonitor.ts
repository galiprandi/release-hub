import { useCallback, useEffect, useState, useRef } from 'react';
import { extractRoutes } from '../utils';
import type { SekiPipelineEvent } from '../types';

const HEALTH_STORAGE_KEY = 'seki:health:endpoints:v1';
const HEALTH_CHECK_TIMEOUT = 5000; // 5 seconds

export type Environment = 'staging' | 'production';

export interface HealthEndpoint {
  id: string; // product:service:env format
  product: string; // org/repo
  service: string; // service name (e.g. stock-control, users)
  url: string;
  environment: Environment;
  lastChecked: string;
  isHealthy: boolean | null; // null = not checked yet
  responseTime?: number;
  error?: string;
  details?: string; // response body from health endpoint
}

interface StoredEndpoints {
  endpoints: HealthEndpoint[];
  version: number;
}

function getStoredEndpoints(): HealthEndpoint[] {
  if (typeof window === 'undefined') return [];
  const stored = localStorage.getItem(HEALTH_STORAGE_KEY);
  if (!stored) return [];
  try {
    const parsed: StoredEndpoints = JSON.parse(stored);
    return parsed.endpoints || [];
  } catch {
    return [];
  }
}

function saveEndpoints(endpoints: HealthEndpoint[]) {
  if (typeof window === 'undefined') return;
  const data: StoredEndpoints = {
    endpoints,
    version: 1,
  };
  localStorage.setItem(HEALTH_STORAGE_KEY, JSON.stringify(data));
}

function extractServiceName(url: string): string {
  // Extract service name from URLs like:
  // https://seki-stag.example.corp/my-product/api/stock-control
  // https://seki-stag.example.corp/my-product/api/
  // https://my-product-bff-api-staging.example.com (root path -> /)

  try {
    const urlObj = new URL(url);
    const pathParts = urlObj.pathname.split('/').filter(Boolean);

    // If it's a Seki URL (has /api/ in the path)
    if (pathParts.includes('api')) {
      const apiIndex = pathParts.indexOf('api');
      // If there's something after /api/ (e.g. /api/stock-control)
      if (pathParts[apiIndex + 1]) {
        return pathParts[apiIndex + 1];
      }
      // If /api/ is at the end (e.g. /my-product/api/)
      // use the previous segment (the repo name)
      if (apiIndex > 0) {
        return pathParts[apiIndex - 1];
      }
    }

    // If there are path parts, use the last one
    if (pathParts.length > 0) {
      return pathParts[pathParts.length - 1];
    }

    // If no path (URL ends in /), it's a root route
    // Show "/" instead of extracting from hostname
    return '/';
  } catch {
    return 'unknown';
  }
}

function detectEnvironment(url: string): Environment {
  // Detect environment based on the URL
  if (url.includes('-stag.') || url.includes('staging') || url.includes('.stag.')) {
    return 'staging';
  }
  // Internal cluster URLs without "stag" are considered the current environment
  // Default to staging for seki-stag URLs
  if (url.includes('seki-stag')) {
    return 'staging';
  }
  if (url.includes('seki-prod') || url.includes('prod.')) {
    return 'production';
  }
  // Default to staging if it cannot be determined
  return 'staging';
}

async function checkHealth(url: string): Promise<{ isHealthy: boolean; responseTime: number; error?: string; details?: string }> {
  const startTime = performance.now();

  try {
    // Use the local proxy to avoid CORS in development
    // The proxy is configured in vite.config.ts
    const isDev = typeof window !== 'undefined' && window.location.hostname === 'localhost';
    const proxyUrl = isDev
      ? `/health-proxy?url=${encodeURIComponent(url)}`
      : url.endsWith('/') ? `${url}health` : `${url}/health`;

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), HEALTH_CHECK_TIMEOUT);

    const response = await fetch(proxyUrl, {
      method: 'GET',
      signal: controller.signal,
    });

    clearTimeout(timeoutId);

    // For the proxy, check the response status code
    const isHealthy = response.status >= 200 && response.status < 300;
    const responseTime = Math.round(performance.now() - startTime);

    // Capture the response body for more details (always)
    let details: string | undefined;
    try {
      const text = await response.text();
      if (text && text.trim()) {
        details = text;
      }
    } catch {
      // If we can't read the body, continue without details
    }

    if (!response.ok) {
      return { isHealthy: false, responseTime, error: `HTTP ${response.status}`, details };
    }

    return { isHealthy, responseTime, details };
  } catch (error) {
    const responseTime = Math.round(performance.now() - startTime);

    if (error instanceof Error) {
      if (error.name === 'AbortError') {
        return { isHealthy: false, responseTime, error: 'Timeout' };
      }
      return { isHealthy: false, responseTime, error: error.message };
    }

    return { isHealthy: false, responseTime, error: 'Unknown error' };
  }
}

export function useHealthMonitor() {
  const [endpoints, setEndpoints] = useState<HealthEndpoint[]>(getStoredEndpoints);
  const [isChecking, setIsChecking] = useState(false);
  const checkingRef = useRef<Set<string>>(new Set());
  const endpointsRef = useRef(endpoints);

  // Keep ref in sync with state
  useEffect(() => {
    endpointsRef.current = endpoints;
  }, [endpoints]);

  // Persist changes
  useEffect(() => {
    saveEndpoints(endpoints);
  }, [endpoints]);

  // Extract endpoints from pipeline events
  const extractEndpointsFromEvents = useCallback((product: string, events: SekiPipelineEvent[], environment?: Environment) => {
    // extractRoutes already filters only external URLs accessible from the browser
    const urls = extractRoutes(events);

    if (urls.length === 0) return;

    setEndpoints((prev) => {
      const newEndpoints = [...prev];

      for (const url of urls) {
        const service = extractServiceName(url);
        const env = environment || detectEnvironment(url);
        const id = `${product}:${service}:${env}`;

        // Avoid duplicates
        const exists = newEndpoints.some((ep) => ep.id === id);
        if (!exists) {
          newEndpoints.push({
            id,
            product,
            service,
            url,
            environment: env,
            lastChecked: new Date().toISOString(),
            isHealthy: null, // Pending verification
          });
        }
      }

      return newEndpoints;
    });
  }, []);

  // Check health of a specific endpoint
  const checkEndpoint = useCallback(async (id: string) => {
    if (checkingRef.current.has(id)) return; // Avoid concurrent checks

    // Use ref to avoid dependency on endpoints
    const endpoint = endpointsRef.current.find((ep) => ep.id === id);
    if (!endpoint) return;

    checkingRef.current.add(id);

    try {
      const result = await checkHealth(endpoint.url);

      setEndpoints((prev) =>
        prev.map((ep) =>
          ep.id === id
            ? {
                ...ep,
                isHealthy: result.isHealthy,
                responseTime: result.responseTime,
                error: result.error,
                details: result.details,
                lastChecked: new Date().toISOString(),
              }
            : ep
        )
      );
    } finally {
      checkingRef.current.delete(id);
    }
  }, []);

  // Check all endpoints
  const checkAllEndpoints = useCallback(async () => {
    if (isChecking) return;
    setIsChecking(true);

    // Use ref to avoid dependency on endpoints
    const checkPromises = endpointsRef.current.map(async (ep) => {
      await checkEndpoint(ep.id);
    });

    await Promise.all(checkPromises);
    setIsChecking(false);
  }, [checkEndpoint, isChecking]);

  // Check endpoints of a specific product
  const checkProductEndpoints = useCallback(async (product: string) => {
    // Use ref to avoid dependency on endpoints
    const productEndpoints = endpointsRef.current.filter((ep) => ep.product === product);

    for (const ep of productEndpoints) {
      await checkEndpoint(ep.id);
    }
  }, [checkEndpoint]);

  // Remove endpoints of a product (when removed from favorites)
  const removeProductEndpoints = useCallback((product: string) => {
    setEndpoints((prev) => prev.filter((ep) => ep.product !== product));
  }, []);

  // Remove a specific endpoint
  const removeEndpoint = useCallback((id: string) => {
    setEndpoints((prev) => prev.filter((ep) => ep.id !== id));
  }, []);

  // Get endpoints by environment
  const getEndpointsByEnvironment = useCallback((env: Environment) => {
    return endpoints.filter((ep) => ep.environment === env);
  }, [endpoints]);

  // Get endpoints by product
  const getEndpointsByProduct = useCallback((product: string) => {
    return endpoints.filter((ep) => ep.product === product);
  }, [endpoints]);

  // Count healthy endpoints
  const healthyCount = endpoints.filter((ep) => ep.isHealthy === true).length;
  const unhealthyCount = endpoints.filter((ep) => ep.isHealthy === false).length;
  const pendingCount = endpoints.filter((ep) => ep.isHealthy === null).length;

  return {
    endpoints,
    extractEndpointsFromEvents,
    checkEndpoint,
    checkAllEndpoints,
    checkProductEndpoints,
    removeProductEndpoints,
    removeEndpoint,
    getEndpointsByEnvironment,
    getEndpointsByProduct,
    isChecking,
    stats: {
      total: endpoints.length,
      healthy: healthyCount,
      unhealthy: unhealthyCount,
      pending: pendingCount,
    },
  };
}

export type UseHealthMonitorReturn = ReturnType<typeof useHealthMonitor>;
