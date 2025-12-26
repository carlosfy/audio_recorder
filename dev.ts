// Initial build
console.log("Building app.js...");
const buildCommand = new Deno.Command("deno", {
  args: ["bundle", "--check", "app.ts", "-o", "app.js"],
});

const buildOutput = await buildCommand.output();

if (buildOutput.success) {
  console.log("Initial build successful.");
} else {
  console.error(new TextDecoder().decode(buildOutput.stderr));
  console.error("Initial build failed.");
  Deno.exit(1);
}

// Server handler (copied from server.ts)
const handler = async (req: Request): Promise<Response> => {
  const url = new URL(req.url);
  if (url.pathname === "/" || url.pathname === "/index.html") {
    const file = await Deno.readTextFile("./index.html");
    return new Response(file, {
      headers: { "Content-Type": "text/html" },
    });
  }
  if (url.pathname === "/app.js") {
    const file = await Deno.readTextFile("./app.js");
    return new Response(file, {
      headers: { "Content-Type": "application/javascript" },
    });
  }
  return new Response("Not Found", { status: 404 });
};

// Load cert and key (copied from server.ts)
const cert = await Deno.readTextFile("./localhost.pem");
const key = await Deno.readTextFile("./localhost-key.pem");

// Start the server (non-blocking)
Deno.serve({ port: 8000, cert, key }, handler);
console.log("Serving at https://localhost:8000");

// Watcher for app.ts changes
let timeoutId: number | null = null;
const watcher = Deno.watchFs("./app.ts");
console.log("Watching for changes in app.ts...");

for await (const event of watcher) {
  if (event.kind !== "modify") continue;

  if (timeoutId !== null) {
    clearTimeout(timeoutId);
  }
  timeoutId = setTimeout(async () => {
    console.log("Change detected. Rebuilding...");
    const command = new Deno.Command("deno", {
      args: ["bundle", "--check", "app.ts", "-o", "app.js"],
    });
    const output = await command.output();
    if (output.success) {
      console.log("Rebuild successful.");
    } else {
      console.error(new TextDecoder().decode(output.stderr));
      console.log("Rebuild failed.");
    }
  }, 300); // Debounce to avoid multiple triggers from a single save
}
