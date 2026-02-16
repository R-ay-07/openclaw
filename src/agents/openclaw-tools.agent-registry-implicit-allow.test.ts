import { beforeEach, describe, expect, it } from "vitest";
import "./test-helpers/fast-core-tools.js";
import {
  getCallGatewayMock,
  resetSessionsSpawnConfigOverride,
  setSessionsSpawnConfigOverride,
} from "./openclaw-tools.subagents.sessions-spawn.test-harness.js";
import { resetSubagentRegistryForTests } from "./subagent-registry.js";

const callGatewayMock = getCallGatewayMock();

type CreateOpenClawTools = (typeof import("./openclaw-tools.js"))["createOpenClawTools"];
type CreateOpenClawToolsOpts = Parameters<CreateOpenClawTools>[0];

async function getAgentsListTool(opts: CreateOpenClawToolsOpts) {
  const { createOpenClawTools } = await import("./openclaw-tools.js");
  const tool = createOpenClawTools(opts).find((candidate) => candidate.name === "agents_list");
  if (!tool) {
    throw new Error("missing agents_list tool");
  }
  return tool;
}

async function getSessionsSpawnTool(opts: CreateOpenClawToolsOpts) {
  const { createOpenClawTools } = await import("./openclaw-tools.js");
  const tool = createOpenClawTools(opts).find((candidate) => candidate.name === "sessions_spawn");
  if (!tool) {
    throw new Error("missing sessions_spawn tool");
  }
  return tool;
}

describe("agent registry implicit allow (#17330)", () => {
  beforeEach(() => {
    resetSessionsSpawnConfigOverride();
    resetSubagentRegistryForTests();
    callGatewayMock.mockReset();
  });

  it("agents_list returns all agents from agents.list when allowAgents is not configured", async () => {
    setSessionsSpawnConfigOverride({
      session: {
        mainKey: "main",
        scope: "per-sender",
      },
      agents: {
        list: [
          { id: "main", name: "Hal", default: true },
          { id: "coding", name: "Codex" },
          { id: "windows", name: "Winston" },
          { id: "security", name: "Sentinel" },
        ],
      },
    });

    const tool = await getAgentsListTool({
      agentSessionKey: "main",
      agentChannel: "web",
    });

    const result = await tool.execute("call-list-1", {});
    const details = result.details as {
      requester: string;
      allowAny: boolean;
      agents: Array<{ id: string; name?: string; configured: boolean }>;
    };

    expect(details.requester).toBe("main");
    // All 4 agents should be listed (implicit allow from agents.list).
    expect(details.agents).toHaveLength(4);
    const ids = details.agents.map((a) => a.id).toSorted();
    expect(ids).toEqual(["coding", "main", "security", "windows"]);
  });

  it("sessions_spawn allows cross-agent spawning when agents.list has the target (no explicit allowAgents)", async () => {
    callGatewayMock.mockImplementation(async (opts: unknown) => {
      const request = opts as { method?: string; params?: unknown };
      if (request.method === "agent") {
        const _params = request.params as { sessionKey?: string } | undefined;
        return { runId: "run-implicit-1", status: "accepted", acceptedAt: Date.now() };
      }
      if (request.method === "agent.wait") {
        return { status: "timeout" };
      }
      return {};
    });

    setSessionsSpawnConfigOverride({
      session: {
        mainKey: "main",
        scope: "per-sender",
      },
      agents: {
        list: [
          { id: "main", name: "Hal", default: true },
          { id: "coding", name: "Codex" },
          { id: "security", name: "Sentinel" },
        ],
      },
    });

    const tool = await getSessionsSpawnTool({
      agentSessionKey: "main",
      agentChannel: "web",
    });

    const result = await tool.execute("call-implicit-spawn-1", {
      task: "analyze code",
      agentId: "coding",
    });

    expect(result.details).toMatchObject({
      status: "accepted",
      runId: "run-implicit-1",
    });
  });

  it("sessions_spawn still forbids when agents.list is empty and allowAgents is not configured", async () => {
    setSessionsSpawnConfigOverride({
      session: {
        mainKey: "main",
        scope: "per-sender",
      },
    });

    const tool = await getSessionsSpawnTool({
      agentSessionKey: "main",
      agentChannel: "web",
    });

    const result = await tool.execute("call-no-list-1", {
      task: "analyze code",
      agentId: "coding",
    });

    expect(result.details).toMatchObject({
      status: "forbidden",
    });
  });

  it("sessions_spawn honours explicit empty allowAgents even with agents.list", async () => {
    setSessionsSpawnConfigOverride({
      session: {
        mainKey: "main",
        scope: "per-sender",
      },
      agents: {
        list: [
          {
            id: "main",
            name: "Hal",
            default: true,
            subagents: {
              allowAgents: [], // Explicit empty = deny all.
            },
          },
          { id: "coding", name: "Codex" },
        ],
      },
    });

    const tool = await getSessionsSpawnTool({
      agentSessionKey: "main",
      agentChannel: "web",
    });

    const result = await tool.execute("call-explicit-deny-1", {
      task: "analyze code",
      agentId: "coding",
    });

    expect(result.details).toMatchObject({
      status: "forbidden",
    });
  });
});
