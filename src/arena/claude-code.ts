import { spawn } from 'node:child_process';
import { tmpdir } from 'node:os';
import { buildSchema, buildSystemPrompt, parseDecision } from './claude.ts';
import type { Observation } from './observation.ts';
import type { Decision, Player, Seat } from './player.ts';

const TIMEOUT_MSEC = 120_000;

/** The part of the output of "claude -p --output-format json" that is used here. */
interface CliResult {
  is_error: boolean;
  result?: string;
  structured_output?: unknown;
  total_cost_usd: number;
  usage: {
    input_tokens: number;
    cache_creation_input_tokens: number;
    cache_read_input_tokens: number;
    output_tokens: number;
  };
}

function run(args: string[], input: string): Promise<CliResult> {
  return new Promise((resolve, reject) => {
    // Runs outside the repository, so that the model gets nothing but the game.
    const child = spawn('claude', args, { cwd: tmpdir(), timeout: TIMEOUT_MSEC });
    let stdout = '';
    let stderr = '';
    child.stdout.setEncoding('utf8').on('data', (chunk: string) => (stdout += chunk));
    child.stderr.setEncoding('utf8').on('data', (chunk: string) => (stderr += chunk));
    child.on('error', reject);
    child.on('close', (code) => {
      try {
        resolve(JSON.parse(stdout) as CliResult);
      } catch {
        reject(new Error(`claude exited with ${code}: ${(stderr || stdout).trim().slice(-500)}`));
      }
    });
    child.stdin.on('error', () => undefined);
    child.stdin.end(input);
  });
}

/** Plays through the Claude Code CLI, which needs no API key. Starts one process per turn. */
export class ClaudeCodePlayer implements Player {
  readonly name: string;
  readonly #seat: Seat;
  readonly #args: string[];
  readonly #usage = { input: 0, output: 0, cost: 0, passes: 0 };

  constructor(model: string, seat: Seat) {
    this.name = model;
    this.#seat = seat;
    this.#args = [
      '--print',
      ...['--model', model],
      ...['--effort', 'low'],
      ...['--system-prompt', buildSystemPrompt(seat)],
      ...['--json-schema', JSON.stringify(buildSchema(seat))],
      ...['--tools', ''],
      ...['--output-format', 'json'],
      '--safe-mode',
      '--no-session-persistence',
    ];
  }

  async decide(observation: Observation): Promise<Decision | null> {
    const reply = await run(this.#args, JSON.stringify(observation));
    // Such as a usage limit or an unknown model. The next turn would fail as well.
    if (reply.is_error) throw new Error(`${this.name}: ${reply.result ?? 'claude failed'}`);
    const { usage } = reply;
    this.#usage.input +=
      usage.input_tokens + usage.cache_creation_input_tokens + usage.cache_read_input_tokens;
    this.#usage.output += usage.output_tokens;
    this.#usage.cost += reply.total_cost_usd;
    const decision = parseDecision(JSON.stringify(reply.structured_output ?? null), this.#seat);
    if (!decision) this.#usage.passes += 1;
    return decision;
  }

  report(): string {
    const { input, output, cost, passes } = this.#usage;
    return `${input} input tokens, ${output} output tokens, $${cost.toFixed(3)} at API prices, ${passes} unusable answers`;
  }
}
