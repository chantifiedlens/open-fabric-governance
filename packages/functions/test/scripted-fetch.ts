/**
 * A `fetch` for tests that answers from a script and records what it was
 * asked. A test fails when the code under test makes a request that the
 * script has no answer for.
 */

export interface RecordedCall {
  url: string;
  method: string;
  authorization: string | null;
  body: unknown;
  redirect: string | undefined;
}

export interface ScriptedAnswer {
  status: number;
  body?: unknown;
  headers?: Record<string, string>;
}

type Step = ScriptedAnswer | Error;

export function answer(
  status: number,
  body?: unknown,
  headers?: Record<string, string>
): ScriptedAnswer {
  return { status, body, headers };
}

export class ScriptedFetch {
  readonly calls: RecordedCall[] = [];
  private readonly steps: Step[] = [];

  /** Adds answers, used in the order of the requests. */
  then(...steps: Step[]): this {
    this.steps.push(...steps);
    return this;
  }

  get remaining(): number {
    return this.steps.length;
  }

  readonly fetch: typeof fetch = async (input, init) => {
    const headers = new Headers(init?.headers);
    this.calls.push({
      url: String(input),
      method: init?.method ?? 'GET',
      authorization: headers.get('authorization'),
      body: typeof init?.body === 'string' ? JSON.parse(init.body) : undefined,
      redirect: init?.redirect,
    });
    const step = this.steps.shift();
    if (step === undefined) {
      throw new Error(`Unexpected request: ${String(input)}`);
    }
    if (step instanceof Error) throw step;
    // A response without content must not be given a body.
    const hasBody = step.body !== undefined && step.status !== 204;
    return new Response(hasBody ? JSON.stringify(step.body) : null, {
      status: step.status,
      headers: step.headers,
    });
  };
}
