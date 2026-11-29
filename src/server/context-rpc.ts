// Server only (reads SANITY_ORGANIZATION_TOKEN). Import only from `src/server/` modules used by `+api`
// files. One stateless JSON-RPC `tools/call` to a Sanity Context endpoint, called from code (no LLM).
// Plan 10: the MCP client's session setup cost 3–4.5 s per request; a single call is about 1.2 s.

export const CONTEXT_TIMEOUT_MS = 8_000;

export class ContextError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ContextError";
  }
}

type ToolResult = { content?: { type: string; text?: string }[]; isError?: boolean };
type RpcReply = { result?: ToolResult; error?: { code: number; message: string } };

/** The JSON-RPC reply from a plain JSON body or a server-sent-events body ("data: {...}"). */
function readReply(raw: string): RpcReply | undefined {
  const lines = raw.trim().startsWith("{") ? [raw] : raw.split("\n").filter((l) => l.startsWith("data:")).map((l) => l.slice(5));
  for (const line of lines) {
    try {
      const reply = JSON.parse(line) as RpcReply;
      if (reply.result || reply.error) return reply;
    } catch {
      // keep looking
    }
  }
  return undefined;
}

/**
 * Calls one tool on the endpoint at `url` and returns its text content (every text item, joined).
 * Throws ContextError for configuration, transport, or tool errors. `envName` names the URL's
 * variable in error messages.
 */
export async function callContextTool(
  url: string | undefined,
  envName: string,
  name: string,
  args: Record<string, unknown>,
): Promise<string> {
  const token = process.env.SANITY_ORGANIZATION_TOKEN;
  if (!url || !token) throw new ContextError(`${envName} or SANITY_ORGANIZATION_TOKEN isn't set`);

  let res: Response;
  try {
    res = await fetch(url, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: "application/json, text/event-stream",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } }),
      signal: AbortSignal.timeout(CONTEXT_TIMEOUT_MS),
    });
  } catch (error) {
    throw new ContextError(`Context request failed: ${(error as Error).message}`);
  }
  const raw = await res.text();
  const reply = readReply(raw);
  if (!res.ok || !reply) throw new ContextError(`Context HTTP ${res.status}: ${(reply?.error?.message ?? raw).slice(0, 300)}`);
  if (reply.error) throw new ContextError(`Context error ${reply.error.code}: ${reply.error.message}`);

  const text = (reply.result?.content ?? [])
    .filter((c) => c.type === "text" && c.text)
    .map((c) => c.text)
    .join("\n");
  if (reply.result?.isError) throw new ContextError(`${name} failed: ${text.slice(0, 500)}`);
  return text;
}
