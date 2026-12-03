// Represents transport latency in the local fixture adapter. Cancels on navigation.
export function mockResponse<T>(
  value: T,
  delay: number,
  signal: AbortSignal,
): Promise<T> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) {
      reject(signal.reason);
      return;
    }
    const timer = window.setTimeout(
      () => {
        signal.removeEventListener('abort', cancel);
        resolve(value);
      },
      Math.max(delay, 1200),
    );
    function cancel() {
      window.clearTimeout(timer);
      reject(signal.reason);
    }
    signal.addEventListener('abort', cancel, { once: true });
  });
}
