/** Runtime configuration. Values match the local docker-compose development stack. */
export const APP_CONFIG = {
  apiBaseUrl: 'http://localhost:8080',
  keycloak: {
    url: 'http://localhost:8180',
    realm: 'eventflow',
    clientId: 'eventflow-web',
  },
  /** G-07: no currency exists in the model, so amounts render bare. */
  currencyLabel: '',
  /** G-08: dates are LocalDateTime with no offset; render as-is with this qualifier. */
  timezoneLabel: 'event local time',
  seatPollIntervalMs: 15000,
} as const;
