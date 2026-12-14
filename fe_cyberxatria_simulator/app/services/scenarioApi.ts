const configuredApi = process.env.NEXT_PUBLIC_API_BASE_URL;

export const scenarioApiBase = !configuredApi || configuredApi === 'same-origin' ? '' : configuredApi.replace(/\/+$/, '');
