// Reconstructed from the deployed Vercel source (the connector response clipped only its final error handler).
// Public verification is delegated to the Supabase admin-api public.product.verify action.
const SUPABASE_URL = "https://tguzbulfnppqfwrqxgpg.supabase.co";
const PUBLISHABLE_KEY = "sb_publishable_lnOkdYp5h8YLmQMnWfxsPw_J1eEYI2E";

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store, max-age=0");
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Method not allowed" });
  }

  try {
    const raw = String(req.body?.phone ?? "").trim();
    const phone = raw.replace(/[০-৯]/g, (digit) => String("০১২৩৪৫৬৭৮৯".indexOf(digit)));
    const digits = phone.replace(/\D/g, "");
    if (digits.length < 10 || digits.length > 13) {
      return res.status(400).json({ error: "সঠিক বাংলাদেশি মোবাইল নম্বর লিখুন।" });
    }

    const upstream = await fetch(SUPABASE_URL + "/functions/v1/admin-api", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        apikey: PUBLISHABLE_KEY,
        Authorization: "Bearer " + PUBLISHABLE_KEY,
        Accept: "application/json"
      },
      body: JSON.stringify({ action: "public.product.verify", phone }),
      signal: AbortSignal.timeout(12000)
    });
    const responseText = await upstream.text();
    let data;
    try {
      data = responseText ? JSON.parse(responseText) : {};
    } catch {
      data = { error: "Verification service returned an invalid response" };
    }
    if (!upstream.ok) {
      return res.status(upstream.status).json({
        error: data.error || data.message || "Verification service could not complete the request."
      });
    }
    return res.status(200).json(data);
  } catch (error) {
    console.error("Ayusokti verify proxy failed:", error);
    return res.status(502).json({ error: "Verification service is temporarily unavailable" });
  }
}
