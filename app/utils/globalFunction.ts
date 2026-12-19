export const sleep = (ms: number): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, ms))

export async function driveFetchWithBackoff(url: string, init: RequestInit, retries = 4): Promise<Response> {
  let attempt = 0
  while (true) {
    const res = await fetch(url, init)
    if (res.status !== 429 && res.status < 500) return res
    if (attempt >= retries) return res
    await sleep(5000 + Math.random() * 25000 + attempt * 2000)
    attempt += 1
  }
}

