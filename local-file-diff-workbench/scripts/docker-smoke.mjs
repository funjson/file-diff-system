const healthUrl = "http://127.0.0.1:4000/api/health";

for (let attempt = 0; attempt < 30; attempt += 1) {
  try {
    const response = await fetch(healthUrl);
    const body = await response.json();
    if (response.ok && body.status === "ok" && body.offline_mode === true) {
      console.log("Docker smoke passed:", body);
      process.exit(0);
    }
  } catch {
    // Retry while the container starts.
  }
  await new Promise((resolve) => setTimeout(resolve, 1000));
}

console.error(`Docker smoke failed: ${healthUrl} did not become healthy`);
process.exit(1);
