import { createClient } from "npm:@supabase/supabase-js@2.76.1";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const admin = createClient(SUPABASE_URL, SERVICE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false }
});

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" }
  });
}

function hex(bytes: Uint8Array) {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

function constantTimeEqual(a: string, b: string) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

async function sha256(bytes: Uint8Array) {
  return hex(new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)));
}

async function verifySignature(rawBody: Uint8Array, token: string, given: string) {
  if (!/^[a-f0-9]{64}$/i.test(given)) return false;
  const key = await crypto.subtle.importKey(
    "raw", new TextEncoder().encode(token),
    { name: "HMAC", hash: "SHA-256" }, false, ["sign"]
  );
  const signed = new Uint8Array(await crypto.subtle.sign("HMAC", key, rawBody));
  return constantTimeEqual(hex(signed), given.toLowerCase());
}

const ORDER_STATUS_MAP: Record<string, string> = {
  delivered: "delivered",
  cancelled: "cancelled",
  returned: "returned",
  hold: "hold"
};

Deno.serve(async (req: Request) => {
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  let credentials: any;
  try {
    const { data, error } = await admin.rpc("get_steadfast_credentials");
    if (error) throw error;
    credentials = Array.isArray(data) ? data[0] : data;
  } catch {
    return json({ error: "Steadfast credentials are not configured" }, 503);
  }

  const token = String(credentials?.secret_key ?? "");
  if (!token) return json({ error: "Steadfast webhook token is not configured" }, 503);

  const authorization = req.headers.get("Authorization") ?? "";
  const bearer = authorization.match(/^Bearer\\s+(.+)$/i)?.[1] ?? "";

  const rawBuffer = await req.arrayBuffer();
  if (rawBuffer.byteLength > 1024 * 1024) return json({ error: "Payload too large" }, 413);
  const rawBody = new Uint8Array(rawBuffer);
  const signature = req.headers.get("X-Signature") ?? "";

  // Accept either the HMAC X-Signature sample or Steadfast's Bearer token.
  // If a signature header is supplied, it must verify successfully.
  const authenticated = signature
    ? await verifySignature(rawBody, token, signature)
    : constantTimeEqual(bearer, token);
  if (!authenticated) return json({ error: "Unauthorized webhook" }, 401);

  let event: any;
  try {
    event = JSON.parse(new TextDecoder().decode(rawBody));
  } catch {
    return json({ error: "Invalid JSON body" }, 400);
  }
  if (!event || typeof event !== "object" || Array.isArray(event)) {
    return json({ error: "Invalid event payload" }, 400);
  }

  const notificationType = String(event.notification_type ?? "delivery_status").slice(0, 80);
  const invoice = event.invoice ? String(event.invoice).slice(0, 120) : null;
  const consignmentId = event.consignment_id !== undefined && event.consignment_id !== null
    ? String(event.consignment_id).slice(0, 80) : null;

  const suppliedId = req.headers.get("Idempotency-Key") ?? "";
  const eventKey = suppliedId.trim().slice(0, 200) || await sha256(rawBody);

  const { error: eventInsertError } = await admin.from("steadfast_webhook_events").insert({
    event_key: eventKey,
    notification_type: notificationType,
    invoice,
    consignment_id: consignmentId,
    payload: event
  });
  if (eventInsertError?.code === "23505") {
    return json({ status: "success", duplicate: true });
  }
  if (eventInsertError) return json({ error: "Could not record webhook event" }, 500);

  try {
    if (!["delivery_status", "tracking_update"].includes(notificationType)) {
      return json({ status: "success", ignored: true, notification_type: notificationType });
    }

    if (!invoice && !consignmentId) {
      await admin.from("steadfast_webhook_events").delete().eq("event_key", eventKey);
      return json({ error: "Invoice or consignment_id is required" }, 400);
    }

    let order: any = null;
    if (invoice) {
      const { data, error } = await admin.from("orders").select("*").eq("invoice", invoice).maybeSingle();
      if (error) throw error;
      order = data;
    }
    if (!order && consignmentId) {
      const { data, error } = await admin.from("orders").select("*")
        .eq("courier_consignment_id", consignmentId).maybeSingle();
      if (error) throw error;
      order = data;
    }

    if (!order) {
      return json({ status: "success", matched: false });
    }
    if (order.courier_provider && order.courier_provider !== "steadfast") {
      return json({ status: "success", ignored: true, reason: "Different courier provider" });
    }

    const now = new Date().toISOString();
    const trackingMessage = String(event.tracking_message ?? "").slice(0, 2000);
    const courierStatus = notificationType === "delivery_status"
      ? String(event.status ?? "").trim().toLowerCase().slice(0, 100)
      : (order.courier_status ?? "tracking_update");

    const patch: Record<string, unknown> = {
      courier_provider: "steadfast",
      courier_status: courierStatus || order.courier_status || "tracking_update",
      updated_at: now
    };
    if (notificationType === "delivery_status") {
      const mapped = ORDER_STATUS_MAP[courierStatus];
      if (mapped) patch.status = mapped;
    }

    const { error: updateError } = await admin.from("orders").update(patch).eq("id", order.id);
    if (updateError) throw updateError;

    const description = notificationType === "tracking_update"
      ? (trackingMessage || "Steadfast tracking update received")
      : ("Steadfast delivery status: " + (courierStatus || "unknown") +
          (trackingMessage ? " — " + trackingMessage : ""));

    const { error: logError } = await admin.from("order_events").insert({
      order_id: order.id,
      actor_user_id: null,
      event_type: notificationType === "tracking_update" ? "courier_tracking" : "courier_status",
      description,
      details: {
        notification_type: notificationType,
        consignment_id: consignmentId,
        invoice,
        status: event.status ?? null,
        cod_amount: event.cod_amount ?? null,
        delivery_charge: event.delivery_charge ?? null,
        tracking_message: trackingMessage || null,
        updated_at: event.updated_at ?? null
      }
    });
    if (logError) throw logError;

    return json({ status: "success", matched: true, invoice: order.invoice });
  } catch (error) {
    await admin.from("steadfast_webhook_events").delete().eq("event_key", eventKey);
    return json({ error: error instanceof Error ? error.message.slice(0, 300) : "Webhook processing failed" }, 500);
  }
});
