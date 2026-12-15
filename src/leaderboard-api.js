export function createLeaderboardApi(baseUrl) {
  const url = `${baseUrl.replace(/\/+$/, '')}/scores`;

  async function request(options) {
    const response = await fetch(url, { signal: AbortSignal.timeout(8000), ...options });
    if (!response.ok) throw new Error(`Leaderboard request failed (${response.status})`);
    return response.json();
  }

  return {
    async read() {
      const { scores } = await request();
      if (!Array.isArray(scores)) throw new Error('Invalid leaderboard response');
      return scores;
    },

    async save(submission) {
      const result = await request({
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(submission),
      });
      if (typeof result.saved !== 'boolean' || !Array.isArray(result.scores)) {
        throw new Error('Invalid score submission response');
      }
      return result;
    },
  };
}
