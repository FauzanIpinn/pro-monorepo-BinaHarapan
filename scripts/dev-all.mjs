import { spawn } from "node:child_process";
import fs from "node:fs";
import net from "node:net";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, "..");
const BACKEND_DIR = path.join(ROOT_DIR, "backend");
const FRONTEND_DIR = path.join(ROOT_DIR, "frontend");

const ANSI = {
  reset: "\x1b[0m",
  bold: "\x1b[1m",
  green: "\x1b[32m",
  cyan: "\x1b[36m",
  yellow: "\x1b[33m",
  red: "\x1b[31m",
  gray: "\x1b[90m",
};

const onlyArg = process.argv.find((arg) => arg.startsWith("--only="));
const onlyTarget = onlyArg ? onlyArg.split("=")[1] : null;
const runBackend = !onlyTarget || onlyTarget === "backend";
const runFrontend = !onlyTarget || onlyTarget === "frontend";

if (onlyTarget && onlyTarget !== "backend" && onlyTarget !== "frontend") {
  console.error(
    `${ANSI.red}Argumen tidak valid: ${onlyArg}. Gunakan --only=backend atau --only=frontend.${ANSI.reset}`,
  );
  process.exit(1);
}

function readEnvValue(envPath, key, fallback) {
  if (!fs.existsSync(envPath)) return fallback;
  const content = fs.readFileSync(envPath, "utf8");
  const match = content.match(new RegExp(`^${key}=(.*)$`, "m"));
  if (!match) return fallback;
  return match[1].trim().replace(/^["']|["']$/g, "") || fallback;
}

function checkTcpPort(host, port, timeoutMs = 1500) {
  return new Promise((resolve) => {
    const socket = new net.Socket();
    let settled = false;

    const finish = (ok) => {
      if (settled) return;
      settled = true;
      socket.destroy();
      resolve(ok);
    };

    socket.setTimeout(timeoutMs);
    socket.once("connect", () => finish(true));
    socket.once("timeout", () => finish(false));
    socket.once("error", () => finish(false));
    socket.connect(port, host);
  });
}

function preflightChecks() {
  const errors = [];
  const warnings = [];

  if (runBackend) {
    if (!fs.existsSync(path.join(BACKEND_DIR, "vendor"))) {
      errors.push(
        "Folder backend/vendor belum ditemukan. Jalankan: cd backend && composer install",
      );
    }
    if (!fs.existsSync(path.join(BACKEND_DIR, ".env"))) {
      errors.push(
        "File backend/.env belum ditemukan. Salin dari backend/.env.example lalu isi kredensial PostgreSQL.",
      );
    }
  }

  if (runFrontend) {
    if (!fs.existsSync(path.join(FRONTEND_DIR, "node_modules"))) {
      errors.push(
        "Folder frontend/node_modules belum ditemukan. Jalankan: cd frontend && npm install",
      );
    }
    if (!fs.existsSync(path.join(FRONTEND_DIR, ".env.local"))) {
      warnings.push(
        "File frontend/.env.local belum ada (akan memakai default LARAVEL_API_URL=http://127.0.0.1:8000). Disarankan salin dari frontend/.env.example.",
      );
    }
  }

  for (const warn of warnings) {
    console.warn(`${ANSI.yellow}[WARN]${ANSI.reset} ${warn}`);
  }

  if (errors.length > 0) {
    console.error(`\n${ANSI.red}${ANSI.bold}Pre-flight check gagal:${ANSI.reset}`);
    for (const err of errors) {
      console.error(`  - ${err}`);
    }
    console.error("");
    process.exit(1);
  }
}

function pipePrefixed(stream, label, color, target) {
  let buffer = "";
  stream.on("data", (chunk) => {
    buffer += chunk.toString();
    const lines = buffer.split(/\r?\n/);
    buffer = lines.pop() ?? "";
    for (const line of lines) {
      target.write(`${color}[${label}]${ANSI.reset} ${line}\n`);
    }
  });
  stream.on("end", () => {
    if (buffer.length > 0) {
      target.write(`${color}[${label}]${ANSI.reset} ${buffer}\n`);
      buffer = "";
    }
  });
}

function killProcessTree(child) {
  if (!child || child.killed || !child.pid) return;

  if (process.platform === "win32") {
    spawn("taskkill", ["/PID", String(child.pid), "/T", "/F"], {
      stdio: "ignore",
    });
  } else {
    child.kill("SIGTERM");
  }
}

async function main() {
  preflightChecks();

  if (runBackend) {
    const envPath = path.join(BACKEND_DIR, ".env");
    const dbHost = readEnvValue(envPath, "DB_HOST", "127.0.0.1");
    const dbPort = Number.parseInt(readEnvValue(envPath, "DB_PORT", "5432"), 10);
    const dbReady = await checkTcpPort(dbHost, dbPort);

    if (dbReady) {
      console.log(
        `${ANSI.green}[DB]${ANSI.reset} PostgreSQL terdeteksi aktif di ${dbHost}:${dbPort}`,
      );
    } else {
      console.warn(
        `${ANSI.yellow}[DB]${ANSI.reset} Peringatan: PostgreSQL belum merespons di ${dbHost}:${dbPort}. Pastikan service PostgreSQL sudah berjalan.`,
      );
    }
  }

  const children = [];
  let shuttingDown = false;

  const shutdown = (exitCode = 0) => {
    if (shuttingDown) return;
    shuttingDown = true;

    console.log(
      `\n${ANSI.gray}Menghentikan seluruh server...${ANSI.reset}`,
    );
    for (const child of children) {
      killProcessTree(child);
    }

    setTimeout(() => process.exit(exitCode), 250);
  };

  process.on("SIGINT", () => shutdown(0));
  process.on("SIGTERM", () => shutdown(0));

  const launch = (label, color, command, args, cwd, useShell = false) => {
    const child = spawn(command, args, {
      cwd,
      shell: useShell,
      env: { ...process.env, FORCE_COLOR: "1" },
      stdio: ["ignore", "pipe", "pipe"],
    });

    children.push(child);
    pipePrefixed(child.stdout, label, color, process.stdout);
    pipePrefixed(child.stderr, label, color, process.stderr);

    child.on("error", (err) => {
      console.error(
        `${ANSI.red}[${label}] Gagal memulai proses: ${err.message}${ANSI.reset}`,
      );
      shutdown(1);
    });

    child.on("exit", (code) => {
      if (!shuttingDown) {
        console.error(
          `${ANSI.red}[${label}] Berhenti dengan exit code ${code ?? 0}.${ANSI.reset}`,
        );
        shutdown(code ?? 1);
      }
    });
  };

  console.log(`${ANSI.bold}Menyalakan Portal SPP Yayasan Bina Harapan...${ANSI.reset}`);
  if (runBackend) {
    console.log(`  ${ANSI.green}API${ANSI.reset} : http://127.0.0.1:8000`);
    launch(
      "API",
      ANSI.green,
      "php",
      ["artisan", "serve", "--host=127.0.0.1", "--port=8000"],
      BACKEND_DIR,
      false,
    );
  }

  if (runFrontend) {
    const nextBin = path.join(FRONTEND_DIR, "node_modules", "next", "dist", "bin", "next");
    console.log(`  ${ANSI.cyan}WEB${ANSI.reset} : http://localhost:3000`);
    launch(
      "WEB",
      ANSI.cyan,
      process.execPath,
      [nextBin, "dev"],
      FRONTEND_DIR,
      false,
    );
  }

  console.log(`${ANSI.gray}Tekan Ctrl+C untuk menghentikan semua server.${ANSI.reset}\n`);
}

void main();
