export const sleep = (ms: number): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, ms))

export async function fetchDriveWithRetry(
  url: string,
  requestConfiguration: RequestInit,
  retries = 4,
): Promise<Response> {
  let attempt = 0
  while (true) {
    const res = await fetch(url, requestConfiguration)
    // 429 response means: Too Many Requests. && HTTP status code is below 500.
    if (res.status !== 429 && res.status < 500) return res
    if (attempt >= retries) return res
    //Wait 5–30 seconds ... This technique is called jitter.
    await sleep(5000 + Math.random() * 25000 + attempt * 2000)
    attempt += 1
  }
}
