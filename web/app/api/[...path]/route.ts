import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const COOKIE = "cb_session";
const BACKEND = process.env.BACKEND_URL || "http://127.0.0.1:8001";
type Ctx = { params: Promise<{ path: string[] }> };

async function proxy(request: NextRequest, ctx: Ctx) {
  const { path } = await ctx.params;
  const joined = path.join("/");

  // The landing page probes the session on load. Without a cookie the visitor is
  // simply not signed in, so answer it locally instead of emitting a 401 that
  // shows up as a red error in every browser console.
  if (joined === "auth/me" && !request.cookies.get(COOKIE)?.value) {
    return NextResponse.json({ authenticated: false }, { status: 200, headers: { "cache-control": "no-store" } });
  }

  const target = `${BACKEND}/api/${path.map(encodeURIComponent).join("/")}${request.nextUrl.search}`;
  const headers = new Headers();
  const contentType = request.headers.get("content-type");
  if (contentType) headers.set("content-type", contentType);
  const session = request.cookies.get(COOKIE)?.value;
  if (session && joined !== "auth/login") headers.set("authorization", `Bearer ${session}`);
  const init: RequestInit = { method: request.method, headers, cache: "no-store", redirect: "manual" };
  if (!["GET", "HEAD"].includes(request.method)) init.body = await request.arrayBuffer();

  try {
    const upstream = await fetch(target, init);
    if (joined === "auth/login" && request.method === "POST" && upstream.ok) {
      const data = await upstream.json();
      const response = NextResponse.json({ student: data.student, authenticated: true }, { status: upstream.status });
      response.cookies.set(COOKIE, data.access_token, {
        httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production",
        path: "/", maxAge: 60 * 60 * 12,
      });
      return response;
    }
    if (joined === "auth/logout" && request.method === "POST") {
      const response = new Response(await upstream.arrayBuffer(), {
        status: upstream.status,
        headers: { "content-type": upstream.headers.get("content-type") || "application/json" },
      });
      response.headers.append("set-cookie", `${COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`);
      return response;
    }
    const outHeaders = new Headers();
    const type = upstream.headers.get("content-type");
    if (type) outHeaders.set("content-type", type);
    outHeaders.set("cache-control", "no-store");
    if (upstream.headers.get("x-accel-buffering")) outHeaders.set("x-accel-buffering", "no");
    return new Response(upstream.body, { status: upstream.status, headers: outHeaders });
  } catch (error) {
    console.error("FastAPI proxy failed", error);
    return NextResponse.json({ detail: "Backend offline. Start the FastAPI service and check BACKEND_URL." }, { status: 503 });
  }
}

export const GET = proxy;
export const POST = proxy;
export const PATCH = proxy;
export const DELETE = proxy;
export const PUT = proxy;
