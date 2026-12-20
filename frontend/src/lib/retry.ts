/**
 * Retries a read that failed for a transient reason (network/CORS failure or 5xx while the
 * backend is cold-starting). 4xx responses are definitive and are rethrown immediately.
 */
export async function withRetry<T>(fn: () => Promise<T>, retries = 2): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await fn();
    } catch (error) {
      const status = (error as { status?: number })?.status;
      if (attempt >= retries || (status !== undefined && status < 500)) throw error;
      await new Promise((resolve) => setTimeout(resolve, (attempt + 1) * 600));
    }
  }
}
