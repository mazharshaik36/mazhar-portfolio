export async function sendTelegram(
  credentials: { token: string; chat: string },
  text: string,
  send = fetch
): Promise<'accepted' | 'configuration' | 'provider' | 'retry' | 'timeout'> {
  try {
    const response = await send(
      'https://api.telegram.org/bot' + credentials.token + '/sendMessage',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        redirect: 'error',
        signal: AbortSignal.timeout(5000),
        body: JSON.stringify({ chat_id: credentials.chat, text, disable_web_page_preview: true }),
      }
    );
    if (response.ok) {
      const result = (await response.json()) as { ok?: boolean };
      return result.ok === true ? 'accepted' : 'provider';
    }
    await response.body?.cancel();
    if ([401, 403].includes(response.status)) return 'configuration';
    return response.status === 429 || response.status >= 500 ? 'retry' : 'provider';
  } catch (error) {
    return error instanceof Error && ['TimeoutError', 'AbortError'].includes(error.name)
      ? 'timeout'
      : 'provider';
  }
}
