import { Schema, model, type HydratedDocument } from "mongoose";

/**
 * Append-only audit trail (DATABASE_DESIGN.md §3.16). Every catalogue mutation
 * writes one row with the acting user, the action and a small redacted diff.
 */
export interface AuditLogEntry {
  actorId: string | null;
  actorRole: string;
  action: string;
  entityType: string;
  entityId: string;
  before?: Record<string, unknown>;
  after?: Record<string, unknown>;
  requestId: string;
  at: Date;
}

export type AuditLogDocument = HydratedDocument<AuditLogEntry>;

const auditLogSchema = new Schema<AuditLogEntry>(
  {
    actorId: { type: String, default: null },
    actorRole: { type: String, required: true },
    action: { type: String, required: true },
    entityType: { type: String, required: true },
    entityId: { type: String, required: true },
    before: { type: Schema.Types.Mixed, default: undefined },
    after: { type: Schema.Types.Mixed, default: undefined },
    requestId: { type: String, required: true },
    at: { type: Date, default: () => new Date(), required: true },
  },
  { collection: "auditlogs", versionKey: false },
);

auditLogSchema.index({ entityType: 1, entityId: 1, at: -1 }, { name: "by_entity" });
auditLogSchema.index({ actorId: 1, at: -1 }, { name: "by_actor" });
auditLogSchema.index({ action: 1, at: -1 }, { name: "by_action" });
// Two years, per DATABASE_DESIGN.md §3.16.
auditLogSchema.index({ at: 1 }, { name: "retention_ttl", expireAfterSeconds: 60 * 60 * 24 * 730 });

export const AuditLogModel = model<AuditLogEntry>("AuditLog", auditLogSchema);
