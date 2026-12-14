import { AuditLogModel } from "./audit.model.ts";
import type { AuthContext } from "../../middlewares/auth.ts";

export interface RecordAuditInput {
  actor: AuthContext;
  action: string;
  entityType: string;
  entityId: string;
  requestId: string;
  before?: Record<string, unknown>;
  after?: Record<string, unknown>;
}

/**
 * Best-effort audit write after a mutation has committed. A failed audit insert is
 * logged with the request id but does not turn a committed write into a 500, which
 * would invite the client to retry a create and hit the duplicate-code conflict.
 */
export async function recordAudit(input: RecordAuditInput): Promise<void> {
  try {
    await AuditLogModel.create({
      actorId: input.actor.userId,
      actorRole: input.actor.role,
      action: input.action,
      entityType: input.entityType,
      entityId: input.entityId,
      ...(input.before === undefined ? {} : { before: input.before }),
      ...(input.after === undefined ? {} : { after: input.after }),
      requestId: input.requestId,
      at: new Date(),
    });
  } catch (error) {
    console.error(
      `[${input.requestId}] audit write failed for ${input.action}:`,
      error instanceof Error ? error.message : error,
    );
  }
}
