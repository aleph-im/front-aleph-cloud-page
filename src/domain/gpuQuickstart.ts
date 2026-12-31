export function canShowGpuQuickstart(status: string, vendor?: unknown) {
  return (
    status === 'running' &&
    typeof vendor === 'string' &&
    /^nvidia\b/i.test(vendor.trim())
  )
}

// Static scripts only. Never interpolate instance metadata or user input.
// Both the server and client use loopback inside the same container.
function command(detached: boolean) {
  const mode = detached
    ? '-d --name aleph-ollama --entrypoint /bin/sh ollama/ollama'
    : '--entrypoint /usr/bin/timeout ollama/ollama -k 5s 300s /bin/sh'

  return `docker run --rm --init --gpus all -e OLLAMA_HOST=127.0.0.1:11434 ${mode} -c '
  ollama serve &
  server=$!
  for attempt in 1 2 3 4 5 6 7 8 9 10; do
    if ollama list >/dev/null 2>&1; then
      ollama run qwen2.5:0.5b "Explain GPU memory in one sentence." && ollama ps || exit $?
      ${detached ? 'wait "$server"' : 'exit 0'}
      exit $?
    fi
    sleep 1
  done
  echo "Ollama did not become ready" >&2
  exit 1
'`
}

export const gpuQuickstartCommand = command(false)
export const gpuServiceCommand = command(true)
