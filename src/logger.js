const fs = require("node:fs/promises");
const path = require("node:path");

class DebugLogger {
  constructor(file) {
    this.file = file;
    this.pending = Promise.resolve();
  }

  write(message, details) {
    const suffix = details === undefined ? "" : ` ${JSON.stringify(details)}`;
    const line = `[${new Date().toISOString()}] ${message}${suffix}\n`;
    this.pending = this.pending.then(async () => {
      await fs.mkdir(path.dirname(this.file), { recursive: true });
      await fs.appendFile(this.file, line, "utf8");
    });
    return this.pending;
  }

  async close() {
    await this.pending;
  }
}

module.exports = { DebugLogger };
