// Runs the shop on this computer against a throwaway local Supabase with
// sample products and a test owner. Needs Docker. Press Ctrl+C to stop.
//
// The settings below are passed straight to Next.js, which prefers them over
// .env.local, so this never reads from or writes to the live database.
import { spawn, spawnSync } from "node:child_process"
import { copyFileSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { createClient } from "@supabase/supabase-js"

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")
const workdir = path.join(root, ".local-test")
const OWNER = { email: "owner@example.com", password: "local-test-only" }
const SITE_PORT = "3100"
const SITE_URL = `http://localhost:${SITE_PORT}`
const cliEnv = { ...process.env, SUPABASE_TELEMETRY_DISABLED: "1" }

function supabase(args, { capture = false, allowFailure = false } = {}) {
  const result = spawnSync("npx", ["--yes", "supabase@3.8.0", ...args, "--workdir", workdir], {
    cwd: root,
    env: cliEnv,
    encoding: "utf8",
    stdio: capture ? ["ignore", "pipe", "pipe"] : ["ignore", "ignore", "inherit"],
  })
  if (result.status !== 0 && !allowFailure) {
    throw new Error(`supabase ${args[0]} failed\n${result.stderr ?? ""}`)
  }
  return result.stdout ?? ""
}

const stopDatabase = () => supabase(["stop", "--no-backup"], { capture: true, allowFailure: true })

function prepareFiles() {
  rmSync(workdir, { recursive: true, force: true })
  const target = path.join(workdir, "supabase")
  mkdirSync(path.join(target, "migrations"), { recursive: true })
  const config = {
    project_id: "bulkup-local-test",
    api: { port: 55321 },
    db: { port: 55322, shadow_port: 55320, major_version: 17 },
    studio: { port: 55323 },
    auth: { site_url: SITE_URL },
  }
  writeFileSync(path.join(target, "config.jsonc"), JSON.stringify(config, null, 2))
  // The catalogue tables predate the recorded migrations, so they go in first.
  copyFileSync(
    path.join(root, "supabase/tests/baseline.sql"),
    path.join(target, "migrations/20200101000000_baseline.sql")
  )
  for (const file of readdirSync(path.join(root, "supabase/migrations"))) {
    copyFileSync(path.join(root, "supabase/migrations", file), path.join(target, "migrations", file))
  }
  copyFileSync(path.join(root, "local-test/seed.sql"), path.join(target, "seed.sql"))
}

function readSettings() {
  const settings = Object.fromEntries(
    [...supabase(["status", "-o", "env"], { capture: true }).matchAll(/^(\w+)="?(.*?)"?$/gm)].map((m) => [m[1], m[2]])
  )
  if (!["127.0.0.1", "localhost"].includes(new URL(settings.API_URL).hostname)) {
    throw new Error("The test database is not on this computer. Stopping.")
  }
  return settings
}

async function addOwnerAndImage({ API_URL, SERVICE_ROLE_KEY }) {
  const admin = createClient(API_URL, SERVICE_ROLE_KEY, { auth: { persistSession: false } })
  const { data, error } = await admin.auth.admin.createUser({ ...OWNER, email_confirm: true })
  if (error) throw error
  const owner = await admin.from("admin_users").insert({ user_id: data.user.id })
  if (owner.error) throw new Error(owner.error.message)
  const logo = readFileSync(path.join(root, "public/logo.png"))
  const image = await admin.storage
    .from("product-images")
    .upload("sample/logo.png", logo, { contentType: "image/png" })
  if (image.error) throw image.error
}

if (spawnSync("docker", ["info"], { stdio: "ignore" }).status !== 0) {
  console.error("Docker is not running. Open the Docker app, wait until it says it is running, then try again.")
  process.exit(1)
}

let site
let stopping = false
function stop(code = 0) {
  if (stopping) return
  stopping = true
  site?.kill()
  console.log("\nStopping and deleting the test database...")
  stopDatabase()
  process.exit(code)
}
process.on("SIGINT", () => stop())
process.on("SIGTERM", () => stop())

try {
  prepareFiles()
  stopDatabase()
  console.log("Starting the test database. The first run downloads it, which can take several minutes...")
  supabase(["start", "--exclude", "realtime,imgproxy,mailpit,edge-runtime,logflare,vector,supavisor"])
  const settings = readSettings()
  await addOwnerAndImage(settings)

  site = spawn("npx", ["next", "dev", "--port", SITE_PORT], {
    cwd: root,
    stdio: ["ignore", "inherit", "inherit"],
    env: {
      ...process.env,
      NEXT_PUBLIC_SUPABASE_URL: settings.API_URL,
      NEXT_PUBLIC_SUPABASE_ANON_KEY: settings.ANON_KEY,
      SUPABASE_SECRET_KEY: settings.SERVICE_ROLE_KEY,
      NEXT_PUBLIC_SITE_URL: SITE_URL,
      // Not a real number, so test orders never reach the shop's WhatsApp.
      NEXT_PUBLIC_WHATSAPP_STORE_NUMBER: "21600000000",
    },
  })
  site.on("exit", (code) => stop(code ?? 0))
  console.log(`
  Shop      ${SITE_URL}
  Admin     ${SITE_URL}/admin
  Email     ${OWNER.email}
  Password  ${OWNER.password}
  Database  http://localhost:55323

  Everything here is test data. Press Ctrl+C to stop.
`)
} catch (error) {
  console.error(error.message)
  stop(1)
}
