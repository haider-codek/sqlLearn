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
interface Currency {
  code: string
  number: string
  digits: number
  currency: string
  countries: string[]
}

let userType = "Pakistani Rupee"

let currencyData: Currency[] = [
  {
    code: "PKR",
    number: "586",
    digits: 2,
    currency: "Pakistani Rupee",
    countries: ["Pakistan"],
  },
  {
    code: "USD",
    number: "840",
    digits: 2,
    currency: "US Dollar",
    countries: ["United States"],
  },
]

function filterCurrency(keyword: string, currencyData: Currency[]) {
  const normalizeKeyword = keyword.trim().toLowerCase()
  const res = currencyData.filter(
    (data) =>
      data.currency.toLowerCase().includes(normalizeKeyword) ||
      data.code.toLowerCase().includes(normalizeKeyword) ||
      data.countries.some((country) => country.toLowerCase().includes(normalizeKeyword)),
  )

  return res
}

filterCurrency(userType, currencyData)
