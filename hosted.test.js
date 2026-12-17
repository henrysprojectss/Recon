import test from "node:test";
import assert from "node:assert/strict";
import { run } from "./api/[action].js";
test("private snapshots survive requests and reject concurrent updates", async () => {
  let data, etag;
  const store = {
    async get() {
      return (
        data && {
          statusCode: 200,
          blob: { etag: `W/"${etag}"` },
          stream: new Response(data).body,
        }
      );
    },
    async put(path, next, opts) {
      assert.equal(opts.access, "private");
      assert.equal(opts.ifMatch, etag);
      data = next;
      etag = crypto.randomUUID();
    },
  };
  const call = (action, body = {}) =>
    run(action, body, { authorization: "demo-" + "a".repeat(36) }, store);
  const { sample: csv } = (await call("state")).data;
  const results = await Promise.allSettled([
    call("review", { csv, payroll: "First" }),
    call("review", { csv, payroll: "Second" }),
  ]);
  assert.equal(
    results.filter((x) => x.status === "fulfilled" && x.value.code === 200)
      .length,
    1,
  );
  assert.equal(results.filter((x) => x.status === "rejected").length, 1);
  assert.equal((await call("state")).data.runs.length, 1);
});
