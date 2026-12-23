import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { createServer, request } from "node:http";
import { createConnection } from "node:net";

// The pinned CLI has no per-publication address option. Docker Desktop on this
// host ignores a bridge default, while an explicit Docker HostIp is honored.
// Only the guarded child CLI uses this temporary named pipe.
const [project, portList, ...npmArgs] = process.argv.slice(2);
if (process.platform !== "win32" || !/^plotss-(?:phase1(?:b(?:-baseline)?|c)|phase[23])-[a-f0-9]{12}$/.test(project ?? "") ||
    !/^\d{5}(,\d{5}){5}$/.test(portList ?? "")) throw new Error("Expected a guarded Phase 1B CLI invocation.");
const ports = new Set(portList.split(","));
const pipeName = "plotss-local-" + randomUUID();
const pipePath = (name) => "\\\\.\\pipe\\" + name;
const engine = pipePath("dockerDesktopLinuxEngine");

function forward(incoming, response, body) {
  const headers = { ...incoming.headers };
  if (body) {
    delete headers["transfer-encoding"];
    headers["content-length"] = String(body.length);
  }
  const upstream = request({ socketPath: engine, path: incoming.url, method: incoming.method, headers }, (result) => {
    response.writeHead(result.statusCode, result.headers);
    result.pipe(response);
  });
  upstream.on("error", () => { if (!response.headersSent) response.writeHead(502); response.end(); });
  if (body) upstream.end(body);
  else incoming.pipe(upstream);
}

const server = createServer(async (incoming, response) => {
  const url = new URL(incoming.url, "http://docker");
  if (incoming.method !== "POST" || !/^(?:\/v\d+\.\d+)?\/containers\/create$/.test(url.pathname)) {
    forward(incoming, response);
    return;
  }
  try {
    const chunks = [];
    let bytes = 0;
    for await (const chunk of incoming) {
      bytes += chunk.length;
      if (bytes > 4 * 1024 * 1024) throw new Error();
      chunks.push(chunk);
    }
    const config = JSON.parse(Buffer.concat(chunks).toString("utf8"));
    const name = url.searchParams.get("name") ?? "";
    const host = config.HostConfig;
    if (!host) throw new Error("Missing container host configuration");
    if (config.Labels?.["com.supabase.cli.project"] !== project) throw new Error("Mismatched project label");
    if (host.PublishAllPorts || host.NetworkMode === "host") throw new Error("Implicit or host networking was rejected");
    if (!name && !Object.values(host.PortBindings ?? {}).some((bindings) => bindings?.length)) {
      url.searchParams.set("name", "supabase_job" + randomUUID().replaceAll("-", "") + "_" + project);
      incoming.url = url.pathname + url.search;
    } else if (!name.startsWith("supabase_") || !name.endsWith("_" + project)) {
      throw new Error("Unrecognized container name");
    }
    for (const bindings of Object.values(host.PortBindings ?? {})) {
      for (const binding of bindings ?? []) {
        if (!ports.has(binding.HostPort)) throw new Error("Unexpected published port " + (/^\d{1,5}$/.test(binding.HostPort) ? binding.HostPort : "(dynamic)"));
        binding.HostIp = "127.0.0.1";
      }
    }
    forward(incoming, response, Buffer.from(JSON.stringify(config)));
  } catch (error) {
    const known = /^(?:Missing container host configuration|Unrecognized container name|Mismatched project label|Implicit or host networking was rejected|Unexpected published port (?:\d{1,5}|\(dynamic\)))$/;
    response.writeHead(403, { "content-type": "application/json" })
      .end(JSON.stringify({ message: known.test(error.message) ? error.message : "Unrecognized disposable container publication" }));
  }
});

// Docker's interactive exec and attach requests upgrade the HTTP connection.
server.on("upgrade", (incoming, socket, head) => {
  if (!/^\/(?:v\d+\.\d+\/)?(?:exec\/[^/]+\/start|containers\/[^/]+\/attach)(?:\?|$)/.test(incoming.url)) {
    socket.destroy();
    return;
  }
  const upstream = createConnection(engine);
  upstream.on("error", () => socket.destroy());
  socket.on("error", () => upstream.destroy());
  upstream.write(`${incoming.method} ${incoming.url} HTTP/${incoming.httpVersion}\r\n`);
  for (let i = 0; i < incoming.rawHeaders.length; i += 2) {
    upstream.write(`${incoming.rawHeaders[i]}: ${incoming.rawHeaders[i + 1]}\r\n`);
  }
  upstream.write("\r\n");
  upstream.write(head);
  socket.pipe(upstream).pipe(socket);
});
server.on("error", () => { process.exitCode = 1; });
const connections = new Set();
server.on("connection", (socket) => {
  connections.add(socket);
  socket.once("close", () => connections.delete(socket));
});
server.listen({ path: pipePath(pipeName), readableAll: false, writableAll: false }, () => {
  const child = spawn(process.execPath, npmArgs, {
    env: { ...process.env, DOCKER_HOST: "npipe:////./pipe/" + pipeName }, stdio: "inherit", windowsHide: true,
  });
  const finish = (code) => {
    process.exitCode = code ?? 1;
    for (const socket of connections) socket.destroy();
    server.close();
  };
  child.on("error", () => finish(1));
  child.on("exit", finish);
});
