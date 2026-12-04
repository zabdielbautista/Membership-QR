export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);

    // 1. Proxy API requests to Google Apps Script
    if (url.pathname === '/api') {
      const gasUrl = (env.GAS_API_URL || '').trim(); 

      if (!gasUrl) {
        return new Response(JSON.stringify({ ok: false, message: "Missing GAS_API_URL secret in Cloudflare" }), { 
          status: 500, headers: { 'Content-Type': 'application/json' } 
        });
      }

      try {
        const parsedGasUrl = new URL(gasUrl);
        parsedGasUrl.search = url.search; // Keeps ?action=config
        const targetUrl = parsedGasUrl.toString();

        const fetchOptions = {
          method: request.method,
          redirect: 'follow', // Handles Google's redirect safely
          headers: { 'Content-Type': 'text/plain;charset=utf-8' }
        };

        if (request.method === 'POST') {
          fetchOptions.body = await request.text();
        }

        const gasResponse = await fetch(targetUrl, fetchOptions);
        const data = await gasResponse.text();

        return new Response(data, {
          status: 200,
          headers: {
            'Content-Type': 'application/json',
            'Access-Control-Allow-Origin': '*' 
          }
        });
      } catch (err) {
        return new Response(JSON.stringify({ ok: false, message: "Worker Fetch Error: " + err.message }), { 
          status: 500, headers: { 'Content-Type': 'application/json' } 
        });
      }
    }

    // 2. Serve your static website files (HTML, CSS, JS)
    return env.ASSETS.fetch(request);
  }
}