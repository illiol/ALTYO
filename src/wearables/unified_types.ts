export type WearableProvider =
  | 'strava'
  | 'garmin'
  | 'polar'
  | 'suunto'
  | 'coros'
  | 'fitbit_google_health'
  | 'withings'
  | 'oura'
  | 'whoop'
  | 'wahoo'
  | 'ultrahuman'
  | 'health_connect'
  | 'apple_healthkit'
  | 'samsung_health';

export interface OAuthTokenSet {
  provider: WearableProvider;
  accessToken: string;
  refreshToken?: string;
  expiresAt?: number; // Unix timestamp (seconds)
  scope?: string;
  providerUserId?: string;
}

export interface ProviderConfig {
  provider: WearableProvider;
  displayName: string;
  authType: 'oauth2' | 'oauth1' | 'mobile_sdk';
  authUrl?: string;
  tokenUrl?: string;
  apiBaseUrl?: string;
  scopes: string[];
  webhookSupported: boolean;
  notes: string;
}
