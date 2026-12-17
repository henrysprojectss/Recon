# Private local deployment

Use the existing Node server for the wallet already tested. It opens recon.sqlite in the working directory. Start one process only. Never replace this file with a blank database to recover a payroll. When the server is stopped, copy the database and any journal files into protected storage. Preserve the original CSV separately.

The optional Compose setup runs a separate installation. With Docker installed, stop the existing server first and run `docker compose up --build`. Open http://127.0.0.1:4173/health and check for an OK response. The named volume is persistent but starts empty. Use a fresh demo or disposable sender there. Never retry the existing payroll against this separate database. Stop with `docker compose down` and retain the volume.

The container binds the published port to loopback. Keep it private. A future shared deployment needs HTTPS, a fixed origin, request throttling, durable storage with tested backups, a data retention policy, and security review. SQLite and browser drafts are unencrypted. In-memory login sessions expire after one hour or restart. The signing challenge supports single-key accounts. A hosted multi-instance service would require coordinated storage and sessions.
