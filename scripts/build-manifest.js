const fs = require("fs");
const path = require("path");

const ROOT = path.resolve(__dirname, "..");
const SETS_DIR = path.join(ROOT, "data", "sets");
const MANIFEST_PATH = path.join(ROOT, "data", "manifest.json");

function validateSet(set, fileName) {
  const required = ["id", "mode", "category", "title", "lesson", "questions"];
  for (const key of required) {
    if (!set[key]) {
      throw new Error(`[${fileName}] Missing required field: ${key}`);
    }
  }
  if (!Array.isArray(set.questions) || set.questions.length === 0) {
    throw new Error(`[${fileName}] questions must be a non-empty array`);
  }
  set.questions.forEach((q, idx) => {
    if (!q.id || !q.question || !Array.isArray(q.choices) || q.choices.length < 2) {
      throw new Error(`[${fileName}] Invalid question at index ${idx}`);
    }
    if (typeof q.answer !== "number" || q.answer < 0 || q.answer >= q.choices.length) {
      throw new Error(`[${fileName}] Invalid answer index at question ${q.id}`);
    }
  });
}

function build() {
  const files = fs
    .readdirSync(SETS_DIR)
    .filter((f) => f.endsWith(".json"))
    .sort();

  const seenIds = new Set();
  let totalQuestions = 0;

  for (const file of files) {
    const raw = fs.readFileSync(path.join(SETS_DIR, file), "utf8");
    const parsed = JSON.parse(raw);
    validateSet(parsed, file);
    if (seenIds.has(parsed.id)) {
      throw new Error(`[${file}] Duplicate set id: ${parsed.id}`);
    }
    seenIds.add(parsed.id);
    totalQuestions += parsed.questions.length;
  }

  const manifest = {
    generatedAt: new Date().toISOString(),
    setCount: files.length,
    totalQuestions,
    files: files.map((f) => `./data/sets/${f}`)
  };

  fs.writeFileSync(MANIFEST_PATH, JSON.stringify(manifest, null, 2) + "\n", "utf8");
  console.log(`Validated ${files.length} sets (${totalQuestions} questions) -> data/manifest.json`);
}

build();
