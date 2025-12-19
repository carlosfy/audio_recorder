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

const cert = await Deno.readTextFile("./localhost.pem"); // or whatever mkcert named your cert file
const key = await Deno.readTextFile("./localhost-key.pem");

Deno.serve({ port: 8000, cert, key }, handler);

console.log("Serving at http://localhost:8000");
