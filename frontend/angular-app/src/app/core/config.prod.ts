/**
 * Production configuration — swapped in for `config.ts` at build time
 * (angular.json `fileReplacements`, production configuration only).
 *
 * The backend runs on an OCI VPS behind Cloudflare quick tunnels, which
 * issue a new public hostname on every tunnel restart; update these two
 * values when the tunnels are recreated.
 */
export const APP_CONFIG = {
  apiBaseUrl: 'https://subtle-craps-boys-introductory.trycloudflare.com',
  keycloak: {
    url: 'https://fabulous-plains-beats-weapon.trycloudflare.com',
    realm: 'eventflow',
    clientId: 'eventflow-web',
  },
  /** G-07: no currency exists in the model, so amounts render bare. */
  currencyLabel: '',
  /** G-08: dates are LocalDateTime with no offset; render as-is with this qualifier. */
  timezoneLabel: 'event local time',
  seatPollIntervalMs: 15000,
} as const;
