import { app } from "./app.js";
process.umask(0o077);
const bind = process.env.BIND_ADDRESS || "127.0.0.1";
const port = Number(process.env.PORT || 4173);
if (
  bind !== "127.0.0.1" &&
  (!process.env.PUBLIC_ORIGIN || !process.env.RECON_DB)
)
  throw Error("Set PUBLIC_ORIGIN and RECON_DB for container mode.");
const server = app(process.env.RECON_DB || "recon.sqlite").listen(
  port,
  bind,
  () => console.log("RECON listening on " + bind + ":" + port),
);
process.on("SIGTERM", () => server.close());
