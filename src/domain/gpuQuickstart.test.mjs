import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import test from 'node:test'
import {
  canShowGpuQuickstart,
  gpuQuickstartCommand,
  gpuServiceCommand,
} from './gpuQuickstart.ts'

test('only offer the NVIDIA demo on running instances with a known vendor', () => {
  for (const vendor of ['NVIDIA', ' NVIDIA Corporation ', 'nvidia']) {
    assert.equal(canShowGpuQuickstart('running', vendor), true)
  }
  for (const vendor of ['AMD', '', undefined, 'not NVIDIA', null, 12, {}]) {
    assert.equal(canShowGpuQuickstart('running', vendor), false)
  }
  for (const status of [
    'loading',
    'v1',
    'preparing',
    'not-allocated',
    'stopping',
    'stopped',
  ]) {
    assert.equal(canShowGpuQuickstart(status, 'NVIDIA'), false)
  }
})

const [invocation, script, suffix] = gpuQuickstartCommand.split("'")

test('only run a temporary, time-limited container without host ports or mounts', () => {
  assert.equal(
    invocation,
    'docker run --rm --init --gpus all -e OLLAMA_HOST=127.0.0.1:11434 --entrypoint /usr/bin/timeout ollama/ollama -k 5s 300s /bin/sh -c ',
  )
  assert.equal(suffix, '')
})

// Exercise the inner script with shell functions. Never invoke Docker or Ollama.
function simulate(readyAfter, runResult = 0, body = script) {
  return spawnSync(
    '/bin/sh',
    [
      '-c',
      `
    retries=0
    sleep() { retries=$((retries+1)); }
    ollama() {
      case "$1" in
        serve) exit 0 ;;
        list) test "$retries" -ge ${readyAfter} ;;
        run) echo "$*"; return ${runResult} ;;
        ps) echo ps ;;
        *) exit 2 ;;
      esac
    }
    ${body}
  `,
    ],
    { encoding: 'utf8', timeout: 2000, env: { PATH: '/nonexistent' } },
  )
}

test('run one prompt and check processor usage after delayed startup', () => {
  const result = simulate(9)
  assert.equal(result.status, 0)
  assert.equal(
    result.stdout,
    'run qwen2.5:0.5b Explain GPU memory in one sentence.\nps\n',
  )
})

test('unavailable server stops before inference', () => {
  const result = simulate(10)
  assert.equal(result.status, 1)
  assert.equal(result.stdout, '')
  assert.match(result.stderr, /did not become ready/)
})

test('report a failed inference without masking its exit code', () => {
  const result = simulate(0, 12)
  assert.equal(result.status, 12)
  assert.doesNotMatch(result.stdout, /^ps$/m)
})

const [service, serviceScript, end] = gpuServiceCommand.split("'")
test('the detached service has a unique name and publishes no ports', () => {
  assert.equal(
    service,
    'docker run --rm --init --gpus all -e OLLAMA_HOST=127.0.0.1:11434 -d --name aleph-ollama --entrypoint /bin/sh ollama/ollama -c ',
  )
  assert.equal(end, '')
  assert.match(serviceScript, /wait "\$server"/)
})

test('the service verifies inference and waits for the server', () => {
  const result = simulate(1, 0, serviceScript)
  assert.equal(result.status, 0)
  assert.match(result.stdout, /ps\n$/)
})

test('the detached service exits on startup or model failure', () => {
  assert.equal(simulate(10, 0, serviceScript).status, 1)
  assert.equal(simulate(1, 9, serviceScript).status, 9)
})
