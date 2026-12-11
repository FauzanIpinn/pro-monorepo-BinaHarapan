import { type NextRequest, NextResponse } from "next/server";
import { clearAuthCookies, readAuthCookies } from "@/lib/auth-cookie";
import { laravelHttp } from "@/lib/laravel-http";

const ALLOWED_ROOT_SEGMENTS = new Set([
  "parent",
  "admin",
  "treasurer",
  "payments",
]);

const ALLOWED_BINARY_MIME_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "application/pdf",
]);

async function handleProxy(
  request: NextRequest,
  context: { params: Promise<{ path: string[] }> },
): Promise<Response> {
  const { path } = await context.params;

  if (
    !Array.isArray(path) ||
    path.length === 0 ||
    !ALLOWED_ROOT_SEGMENTS.has(path[0]) ||
    path.some((segment) => segment === ".." || segment.includes("\\"))
  ) {
    return NextResponse.json(
      { message: "Endpoint backend tidak valid." },
      { status: 400 },
    );
  }

  const { token } = await readAuthCookies();
  if (!token) {
    return NextResponse.json(
      { message: "Sesi belum aktif. Silakan login terlebih dahulu." },
      { status: 401 },
    );
  }

  const targetPath = `/api/${path.join("/")}${request.nextUrl.search}`;
  const method = request.method.toUpperCase();

  const upstreamHeaders: Record<string, string> = {
    Authorization: `Bearer ${token}`,
  };

  let body: string | ArrayBuffer | FormData | null = null;

  if (method !== "GET" && method !== "HEAD") {
    const incomingContentType = request.headers.get("content-type") || "";

    if (incomingContentType.includes("multipart/form-data")) {
      body = await request.formData();
    } else if (incomingContentType.includes("application/json")) {
      upstreamHeaders["Content-Type"] = "application/json";
      body = await request.text();
    } else if (incomingContentType) {
      upstreamHeaders["Content-Type"] = incomingContentType;
      body = await request.arrayBuffer();
    }
  }

  let upstream;
  try {
    upstream = await laravelHttp(targetPath, {
      method,
      headers: upstreamHeaders,
      body,
    });
  } catch {
    return NextResponse.json(
      {
        message:
          "Tidak dapat terhubung ke server backend Laravel. Pastikan `php artisan serve` sedang berjalan.",
      },
      { status: 502 },
    );
  }

  const upstreamContentType = upstream.contentType;

  // Binary proof streaming (image/PDF) from /api/payments/{id}/proof
  if (!upstreamContentType.includes("application/json")) {
    const responseHeaders = new Headers();

    const baseMime = upstreamContentType.split(";")[0]?.trim().toLowerCase() || "";
    const isSafeInlineMime = ALLOWED_BINARY_MIME_TYPES.has(baseMime);
    const safeContentType = isSafeInlineMime ? baseMime : "application/octet-stream";

    responseHeaders.set("Content-Type", safeContentType);
    responseHeaders.set("X-Content-Type-Options", "nosniff");
    responseHeaders.set("Content-Security-Policy", "default-src 'none'; sandbox");
    responseHeaders.set("Cache-Control", "private, no-store");

    const disposition = upstream.header("content-disposition");
    if (!isSafeInlineMime) {
      responseHeaders.set("Content-Disposition", 'attachment; filename="bukti-pembayaran"');
    } else if (disposition) {
      responseHeaders.set("Content-Disposition", disposition);
    }

    return new Response(new Uint8Array(upstream.buffer), {
      status: upstream.status,
      headers: responseHeaders,
    });
  }

  const payload = upstream.json();
  const response = NextResponse.json(payload, { status: upstream.status });

  if (upstream.status === 401) {
    clearAuthCookies(response);
  }

  return response;
}

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ path: string[] }> },
): Promise<Response> {
  return handleProxy(request, context);
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ path: string[] }> },
): Promise<Response> {
  return handleProxy(request, context);
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ path: string[] }> },
): Promise<Response> {
  return handleProxy(request, context);
}

export async function PUT(
  request: NextRequest,
  context: { params: Promise<{ path: string[] }> },
): Promise<Response> {
  return handleProxy(request, context);
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ path: string[] }> },
): Promise<Response> {
  return handleProxy(request, context);
}
