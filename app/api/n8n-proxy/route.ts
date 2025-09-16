import { NextResponse } from "next/server";

export const runtime = "edge"; // 或 "nodejs"；如需使用 node 包，可切到 "nodejs"

function corsHeaders(extra: Record<string, string> = {}) {
  return {
    "Access-Control-Allow-Origin": "*",
    ...extra,
  };
}

export async function OPTIONS() {
  return new Response(null, {
    status: 204,
    headers: {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
    },
  });
}

export async function POST(req: Request) {
  const webhook = process.env.N8N_WEBHOOK_URL;

  // 开发期打印一下是否读到 env（生产可以删）
  // 只打印 host，避免把完整 URL 打到日志
  try {
    const host = webhook ? new URL(webhook).host : "(undefined)";
    // eslint-disable-next-line no-console
    console.log("[n8n-proxy] N8N_WEBHOOK_URL host =", host);
  } catch {
    // ignore
  }

  if (!webhook) {
    return NextResponse.json(
      {
        error: "Missing N8N_WEBHOOK_URL",
        hint: "Create .env.local at project root and set N8N_WEBHOOK_URL=https://<workspace>.app.n8n.cloud/ai-chat/<workflowId>, then restart dev server.",
      },
      { status: 500 }
    );
  }

  const url = new URL(req.url);
  const wantStream = url.searchParams.get("stream") === "1";

  try {
    const contentType = req.headers.get("content-type") || "";
    let body: BodyInit;

    if (contentType.includes("multipart/form-data")) {
      const form = await req.formData();
      const out = new FormData();
      for (const [k, v] of form.entries()) {
        if (typeof v === "string") out.append(k, v);
        else out.append(k, v, (v as File).name);
      }
      body = out;
    } else if (contentType.includes("application/json")) {
      const json = await req.json();
      body = JSON.stringify(json);
    } else {
      body = await req.text();
    }

    // 发往 n8n，上游尽量保持 chunked
    const upstream = await fetch(webhook, {
      method: "POST",
      body,
      headers: contentType.includes("multipart/form-data")
        ? undefined
        : { "content-type": contentType },
      cache: "no-store",
    });

    const resType = upstream.headers.get("content-type") || "";

    if (wantStream) {
      // 流式直通
      return new Response(upstream.body, {
        status: upstream.status,
        headers: corsHeaders({
          "content-type": resType || "text/plain",
        }),
      });
    }

    // 非流式：收完再回
    if (resType.includes("application/json")) {
      const data = await upstream.json();
      return NextResponse.json(data, { headers: corsHeaders() });
    } else {
      const text = await upstream.text();
      return new Response(text, {
        headers: corsHeaders({ "content-type": resType || "text/plain" }),
      });
    }
  } catch (e: any) {
    // eslint-disable-next-line no-console
    console.error("[n8n-proxy] error:", e);
    return NextResponse.json(
      { error: e?.message || String(e) },
      { status: 500 }
    );
  }
}
