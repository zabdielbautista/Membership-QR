export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);

    if (url.pathname === '/api') {
      const gasUrl = (env.GAS_API_URL || '').trim();

      if (!gasUrl) {
        return new Response(JSON.stringify({ ok: false, message: "Missing GAS_API_URL" }), {
          status: 200, headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' }
        });
      }

      try {
        const targetUrl = new URL(gasUrl);
        targetUrl.search = url.search;

        // 1. Send the initial request to Google
        let response = await fetch(targetUrl.toString(), {
          method: request.method,
          headers: {
            'Content-Type': 'text/plain;charset=utf-8',
            'Accept': 'application/json'
          },
          body: request.method === 'POST' ? await request.text() : null,
          redirect: 'manual' // <--- STOP CLOUDFLARE FROM AUTO-FOLLOWING
        });

        // 2. If Google gives a redirect (302), we MUST follow it with a GET request
        if (response.status >= 300 && response.status < 400) {
          const redirectUrl = response.headers.get('Location');
          if (redirectUrl) {
            // Send a clean GET request to the new URL
            response = await fetch(redirectUrl, {
              method: 'GET',
              headers: { 'Accept': 'application/json' }
            });
          }
        }

        const data = await response.text();

        return new Response(data, {
          status: 200,
          headers: {
            'Content-Type': 'application/json',
            'Access-Control-Allow-Origin': '*'
          }
        });

      } catch (err) {
        return new Response(JSON.stringify({ ok: false, message: "Worker Catch Error: " + err.message }), {
          status: 200, headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' }
        });
      }
    }

    if (env.ASSETS) {
      return env.ASSETS.fetch(request);
    }
    return new Response("Not found", { status: 404 });
  }
}