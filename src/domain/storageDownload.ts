// These requests ask for the entire file. A 206 would save only a fragment.
export async function fetchStorageBlob(url: string): Promise<Blob> {
  const response = await fetch(url)
  if (response.status !== 200) {
    throw new Error(
      `Expected a full download, received HTTP ${response.status}`,
    )
  }
  return response.blob()
}
