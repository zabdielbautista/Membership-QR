export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);

    // 1. Intercept API calls
    if (url.pathname === '/api') {
      const gasUrl = env.GAS_API_URL;
      
      // Check if the secret exists
      if (!gasUrl) {
        return new Response(JSON.stringify({ ok: false, message: "Cloudflare Error: Missing GAS_API_URL secret." }), {
          status: 200, headers: { 'Content-Type': 'application/json' }
        });
      }

      try {
        // Build the target URL (keep the ?action=config part)
        const targetUrl = gasUrl.trim() + url.search;
        
        const fetchOptions = {
          method: request.method,
          redirect: 'follow',
          headers: { 'Content-Type': 'text/plain;charset=utf-8' }
        };

        // Add body for POST requests
        if (request.method === 'POST') {
          fetchOptions.body = await request.text();
        }

        // Fetch from Google Apps Script
        const res = await fetch(targetUrl, fetchOptions);
        const text = await res.text();

        return new Response(text, {
          status: 200,
          headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' }
        });

      } catch (err) {
        // If the fetch fails, return the exact error message
        return new Response(JSON.stringify({ ok: false, message: "Cloudflare Fetch Error: " + err.message }), {
          status: 200, headers: { 'Content-Type': 'application/json' }
        });
      }
    }

    // 2. Serve your website files
    if (env.ASSETS) {
      return env.ASSETS.fetch(request);
    }
    return new Response("Cloudflare Error: Missing ASSETS binding.", { status: 200 });
  }
}