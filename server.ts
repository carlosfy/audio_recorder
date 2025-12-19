const handler = async (req: Request): Promise<Response> => {
  const url = new URL(req.url);
  if (url.pathname === "/" || url.pathname === "/index.html") {
    const file = await Deno.readTextFile("./index.html");
    return new Response(file, {
      headers: { "Content-Type": "text/html" },
    });
  }
  return new Response("Not Found", { status: 404 });
};

Deno.serve({ port: 8000 }, handler);

console.log("Serving at http://localhost:8000");
