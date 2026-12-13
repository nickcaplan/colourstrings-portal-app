/** Public runtime inputs. Deployment binds these outside the immutable app build. */
export interface PortalRuntime {
  environment: 'local' | 'staging' | 'production';
  api: string;
  publishableKey: string;
}
export function parsePortalRuntime(input: unknown, expectedOrigin: string): PortalRuntime {
  if (!input || typeof input !== 'object') throw new Error('Portal environment is not configured');
  const { environment, api, publishableKey } = input as Partial<PortalRuntime>;
  if (!environment || !['local', 'staging', 'production'].includes(environment) || typeof api !== 'string' || typeof publishableKey !== 'string' || !/^sb_publishable_[\w-]+$/.test(publishableKey)) throw new Error('Invalid portal environment configuration');
  const page = new URL(expectedOrigin);
  const backend = new URL(api);
  if (backend.username || backend.password || backend.pathname !== '/' || backend.search || backend.hash) throw new Error('Invalid portal API origin');
  // Hosted bindings require a reviewed site-to-project map. Until then, fail closed.
  if (environment !== 'local' || page.hostname !== '127.0.0.1' || backend.hostname !== '127.0.0.1' || page.protocol !== 'http:' || backend.protocol !== 'http:') throw new Error('This parity slice only permits a disposable loopback environment');
  return { environment, api: backend.origin, publishableKey };
}
