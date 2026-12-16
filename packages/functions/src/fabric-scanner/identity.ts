import type { IdentityKind } from './contracts.js';

/**
 * Says which kind of identity a token stands for: a person or an
 * application. It reads two claims of the token and nothing that identifies
 * anyone, and it does not check the token: the scanning service does that.
 *
 * The answer is used for one thing only: to give the right advice when the
 * scanning service refuses the token. The two kinds of identity get access
 * to the Admin APIs in different ways.
 */
export function describeIdentity(token: string): IdentityKind {
  try {
    const payload: unknown = JSON.parse(
      Buffer.from(token.split('.')[1] ?? '', 'base64url').toString('utf8')
    );
    if (typeof payload !== 'object' || payload === null) return 'unknown';
    const claims = payload as { idtyp?: unknown; scp?: unknown };
    if (claims.idtyp === 'app') return 'application';
    if (claims.idtyp === 'user' || typeof claims.scp === 'string') {
      return 'user';
    }
    // An application token has no delegated scopes.
    return 'application';
  } catch {
    return 'unknown';
  }
}