export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);

    if (url.pathname === '/api') {
      // 1. Ensure the secret exists and has no spaces
      const gasUrl = env.GAS_API_URL ? env.GAS_API_URL.trim() : "";

      if (!gasUrl) {
        return new Response(JSON.stringify({ ok: false, message: "Cloudflare Error: Missing GAS_API_URL secret." }), {
          status: 200, headers: { 'Content-Type': 'application/json' }
        });
      }

      try {
        // 2. Construct the URL properly (keeps ?action=config)
        const targetUrl = new URL(gasUrl);
        targetUrl.search = url.search;

        const fetchOptions = {
          method: request.method,
          redirect: 'follow', // Handles Google's 302 redirect
          headers: {
            'Accept': 'application/json'
          }
        };

        // 3. Handle POST requests
        if (request.method === 'POST') {
          fetchOptions.headers['Content-Type'] = 'text/plain;charset=utf-8';
          fetchOptions.body = await request.text();
        }

        // 4. Fetch from Google
        const response = await fetch(targetUrl.toString(), fetchOptions);
        const text = await response.text();

        // 5. Return to frontend with CORS headers
        return new Response(text, {
          status: 200,
          headers: {
            'Content-Type': 'application/json',
            'Access-Control-Allow-Origin': '*'
          }
        });

      } catch (err) {
        return new Response(JSON.stringify({ ok: false, message: "Worker Fetch Error: " + err.message }), {
          status: 200, headers: { 'Content-Type': 'application/json' }
        });
      }
    }

    if (env.ASSETS) {
      return env.ASSETS.fetch(request);
    }
    return new Response("Not found", { status: 404 });
  }
}