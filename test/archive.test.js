const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const AdmZip = require("adm-zip");
const { Archive, extractFit, parseMonth, previousMonth } = require("../src/archive");

test("calculates calendar months", () => {
  assert.equal(previousMonth(new Date(2026, 11, 26)).label, "2026-11");
  assert.equal(parseMonth("2026-02").end, "2026-02-28");
});

test("extracts FIT from Garmin original ZIP", () => {
  const zip = new AdmZip();
  zip.addFile("activity.fit", Buffer.from("fit-data"));
  assert.deepEqual(extractFit(zip.toBuffer()), Buffer.from("fit-data"));
});

test("skips an activity on a second sync", async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "garmin-test-"));
  const activity = {
    activityId: 42,
    activityName: "Morning Run: Park",
    startTimeLocal: "2026-11-12T07:00:00",
  };
  const archive = new Archive(root, "fit");
  await archive.load();
  let downloads = 0;
  const download = async () => {
    downloads++;
    return Buffer.from("fit-data");
  };
  assert.deepEqual(await archive.sync([activity], download), { downloaded: 1, skipped: 0 });
  assert.deepEqual(await archive.sync([activity], download), { downloaded: 0, skipped: 1 });
  assert.equal(downloads, 1);
  await fs.rm(root, { recursive: true, force: true });
});
