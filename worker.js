export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);

    if (url.pathname === '/api') {
      const gasUrl = (env.GAS_API_URL || '').trim(); 

      if (!gasUrl) {
        return new Response(JSON.stringify({ ok: false, message: "Missing GAS_API_URL secret" }), { 
          status: 200, headers: { 'Content-Type': 'application/json' } 
        });
      }

      try {
        const targetUrl = new URL(gasUrl);
        targetUrl.search = url.search; 

        const fetchOptions = {
          method: request.method,
          headers: { 'Content-Type': 'text/plain;charset=utf-8' }
        };

        if (request.method === 'POST') {
          fetchOptions.body = await request.text();
        }

        // 1. Fetch WITHOUT following the redirect
        let response = await fetch(targetUrl.toString(), { ...fetchOptions, redirect: 'manual' });

        // 2. Manually catch Google's redirect and re-send the POST data
        if (response.status === 302) {
          const redirectUrl = response.headers.get('Location');
          response = await fetch(redirectUrl, fetchOptions);
        }

        const text = await response.text();

        return new Response(text, {
          status: 200,
          headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' }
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