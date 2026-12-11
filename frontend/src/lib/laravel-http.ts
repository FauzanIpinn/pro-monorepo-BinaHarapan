import http from "node:http";
import https from "node:https";
import { getLaravelApiUrl } from "./auth-cookie";

export interface LaravelHttpResponse {
  status: number;
  headers: Record<string, string | string[] | undefined>;
  buffer: Buffer;
  contentType: string;
  header(name: string): string | null;
  json<T = unknown>(): T;
}

export interface LaravelHttpOptions {
  method?: string;
  headers?: Record<string, string>;
  body?: string | Buffer | ArrayBuffer | FormData | null;
  timeoutMs?: number;
}

/**
 * Native node:http / node:https client for server-to-Laravel BFF calls.
 *
 * Avoids Node.js Undici's `Parser.finish` / `onHttpSocketEnd` AssertionError crash
 * that occurs when talking to PHP's built-in `php artisan serve` dev server.
 */
export async function laravelHttp(
  pathAndQuery: string,
  options: LaravelHttpOptions = {},
): Promise<LaravelHttpResponse> {
  const baseUrl = getLaravelApiUrl();
  const normalizedPath = pathAndQuery.startsWith("/")
    ? pathAndQuery
    : `/${pathAndQuery}`;
  const url = new URL(`${baseUrl}${normalizedPath}`);

  const method = (options.method || "GET").toUpperCase();
  const headers: Record<string, string> = {
    Accept: "application/json",
    Connection: "close",
    ...(options.headers || {}),
  };

  let payloadBuffer: Buffer | null = null;

  if (options.body instanceof FormData) {
    // Serialize FormData cleanly via Fetch API Response to get an exact multipart boundary
    const serialized = new Response(options.body);
    const multipartContentType = serialized.headers.get("content-type");
    if (multipartContentType) {
      headers["Content-Type"] = multipartContentType;
    }
    payloadBuffer = Buffer.from(await serialized.arrayBuffer());
  } else if (typeof options.body === "string") {
    payloadBuffer = Buffer.from(options.body, "utf8");
  } else if (Buffer.isBuffer(options.body)) {
    payloadBuffer = options.body;
  } else if (options.body instanceof ArrayBuffer) {
    payloadBuffer = Buffer.from(options.body);
  }

  if (payloadBuffer !== null) {
    headers["Content-Length"] = String(payloadBuffer.byteLength);
  }

  const transport = url.protocol === "https:" ? https : http;

  return new Promise<LaravelHttpResponse>((resolve, reject) => {
    const req = transport.request(
      url,
      {
        method,
        headers,
        timeout: options.timeoutMs ?? 30_000,
      },
      (res) => {
        const chunks: Buffer[] = [];
        res.on("data", (chunk: Buffer | string) => {
          chunks.push(typeof chunk === "string" ? Buffer.from(chunk) : chunk);
        });
        res.on("end", () => {
          const buffer = Buffer.concat(chunks);
          const rawCt = res.headers["content-type"];
          const contentType = Array.isArray(rawCt) ? rawCt[0] || "" : rawCt || "";

          resolve({
            status: res.statusCode ?? 502,
            headers: res.headers,
            buffer,
            contentType,
            header(name: string): string | null {
              const val = res.headers[name.toLowerCase()];
              if (Array.isArray(val)) return val[0] ?? null;
              return val ?? null;
            },
            json<T = unknown>(): T {
              if (buffer.length === 0) return {} as T;
              try {
                return JSON.parse(buffer.toString("utf8")) as T;
              } catch {
                return {} as T;
              }
            },
          });
        });
        res.on("error", reject);
      },
    );

    req.on("timeout", () => {
      req.destroy(new Error("Upstream Laravel request timed out"));
    });
    req.on("error", reject);

    if (payloadBuffer !== null) {
      req.write(payloadBuffer);
    }
    req.end();
  });
}
