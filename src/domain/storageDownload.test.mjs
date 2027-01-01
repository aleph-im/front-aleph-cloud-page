import assert from 'node:assert/strict'
import test from 'node:test'
import { fetchStorageBlob } from './storageDownload.ts'

for (const status of [204, 206, 403, 404, 429, 500, 503]) {
  test(`HTTP ${status} never becomes a download`, async (t) => {
    const response = new Response(status === 204 ? null : 'error', { status })
    t.mock.method(globalThis, 'fetch', async () => response)
    await assert.rejects(fetchStorageBlob('mock'), new RegExp('HTTP ' + status))
    assert.equal(response.bodyUsed, false)
  })
}
test('preserves binary content and requests the specified file', async (t) => {
  const bytes = Uint8Array.of(0, 255, 80, 75)
  t.mock.method(globalThis, 'fetch', async (url) => {
    assert.equal(url, 'mock')
    return new Response(bytes)
  })
  const file = await fetchStorageBlob('mock')
  assert.deepEqual(new Uint8Array(await file.arrayBuffer()), bytes)
})
test('network errors propagate to the notification handler', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => {
    throw new Error('offline')
  })
  await assert.rejects(fetchStorageBlob('mock'), /offline/)
})
test('interrupted body is rejected', async (t) => {
  const response = new Response(
    new ReadableStream({
      start(controller) {
        controller.error(new Error('interrupted'))
      },
    }),
  )
  t.mock.method(globalThis, 'fetch', async () => response)
  await assert.rejects(fetchStorageBlob('mock'), /interrupted/)
})
