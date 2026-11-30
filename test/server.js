import http from "node:http";

export async function startSimpleServer(handler) {
  const server = http.createServer(handler);
  server.keepAliveTimeout = 1;
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();
  return {
    url: `http://127.0.0.1:${port}`,
    close: () =>
      new Promise((resolve) => {
        server.closeAllConnections?.();
        server.close(resolve);
      }),
  };
}

export async function startServer() {
  const server = http.createServer((request, response) => {
    const url = request.url || "/";
    const html = (body) => {
      response.writeHead(200, { "content-type": "text/html; charset=utf-8" });
      response.end(`<html><body>${body}</body></html>`);
    };

    if (url === "/") {
      return html(`
        <a href="/a">a</a>
        <a href="/broken">broken</a>
        <a href="/chain1">chain</a>
        <a href="/loop1">loop</a>
        <a href="sub/page">relative</a>
        <a href="mailto:someone@example.com">mail</a>
        <a href="#section">anchor</a>
        <a href="http://example.invalid/">external</a>
      `);
    }
    if (url === "/a") return html('<a href="/b">b</a>');
    if (url === "/b") return html("b");
    if (url === "/sub/page") return html("page");
    if (url === "/broken") {
      response.writeHead(404, { "content-type": "text/html" });
      return response.end("not found");
    }
    if (url === "/chain1") {
      response.writeHead(301, { location: "/chain2" });
      return response.end();
    }
    if (url === "/chain2") {
      response.writeHead(302, { location: "/chain3" });
      return response.end();
    }
    if (url === "/chain3") return html("end");
    if (url === "/loop1") {
      response.writeHead(302, { location: "/loop2" });
      return response.end();
    }
    if (url === "/loop2") {
      response.writeHead(302, { location: "/loop1" });
      return response.end();
    }
    response.writeHead(404, { "content-type": "text/plain" });
    response.end("no route");
  });

  server.keepAliveTimeout = 1;
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();
  return {
    url: `http://127.0.0.1:${port}`,
    close: () =>
      new Promise((resolve) => {
        server.closeAllConnections?.();
        server.close(resolve);
      }),
  };
}
