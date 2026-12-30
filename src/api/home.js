// Reconstructed from the deployed Vercel source and verified production output (2026-12-30).
// The upstream response + these two HTML edits reproduce the current /api/home body byte-for-byte.
const upstreamUrl = "https://luxiva-website-ldze37r4n-taarunnoqaaga-5433.vercel.app/";
const oldButton = '<button type="button" class="client-track-button" id="clientTrackButton" aria-label="পণ্য যাচাই" title="পণ্য যাচাই">◎ <span>Track</span></button>';
const newButton = '<button type="button" class="client-track-button" id="clientTrackButton" aria-label="পণ্য যাচাই" title="পণ্য যাচাই">◎ <span>Verify</span></button>';
const navScript = '<script id="ayusokti-verify-navigation">(function(){var b=document.getElementById("clientTrackButton");if(b)b.addEventListener("click",function(e){e.preventDefault();window.location.assign("/verify");});})();</script>';

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store, max-age=0");
  res.setHeader("X-Ayusokti-Dashboard", "verify-navigation-v1");
  try {
    const upstream = await fetch(upstreamUrl, { headers: { accept: "text/html" } });
    const type = upstream.headers.get("content-type") || "text/html; charset=utf-8";
    if (!type.toLowerCase().includes("text/html")) {
      const bytes = Buffer.from(await upstream.arrayBuffer());
      res.status(upstream.status).setHeader("Content-Type", type);
      return res.send(bytes);
    }

    let html = await upstream.text();
    if (!html.includes('id="ayusokti-client-profile-premium"')) {
      return res.status(502).send("Ayusokti profile styles are missing.");
    }
    if (html.includes(oldButton)) html = html.replace(oldButton, newButton);
    if (!html.includes(newButton) && !html.includes(">Verify</span></button>")) {
      return res.status(502).send("Verify button is missing.");
    }
    if (!html.includes(navScript)) html = html.replace("</body>", navScript + "</body>");

    res.status(upstream.status).setHeader("Content-Type", type);
    return res.send(html);
  } catch (error) {
    console.error("Ayusokti homepage proxy failed:", error);
    return res.status(502).send("Ayusokti homepage is temporarily unavailable.");
  }
}
