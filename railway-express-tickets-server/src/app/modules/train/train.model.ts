import { Schema, model, type HydratedDocument, type Types } from "mongoose";

/**
 * A physical train (DATABASE_DESIGN.md §3.4).
 *
 * `fromStation`, `toStation` and `durationMinutes` are a service summary so operators
 * can describe the run before the Stations/Routes/Schedules modules exist (ADR-026).
 * They are nullable only because legacy rows predate them; new trains must set them.
 *
 * Ownership is stored as the creator's user id plus a small snapshot of their name,
 * email and role. `counter_staff` may only see and change trains they created; the
 * snapshot means listing trains never requires a join into Better Auth's collection.
 * Creator fields are nullable so the legacy rows written before this feature remain
 * readable by admins (they simply have no owner).
 */
export interface Train {
  code: string;
  name: string;
  fromStation: string | null;
  toStation: string | null;
  /** Total journey time in whole minutes, 1–2880. */
  durationMinutes: number | null;
  active: boolean;
  createdBy: Types.ObjectId | null;
  createdByName: string | null;
  createdByEmail: string | null;
  createdByRole: string | null;
  updatedBy: Types.ObjectId | null;
  updatedByName: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export type TrainDocument = HydratedDocument<Train>;

const trainSchema = new Schema<Train>(
  {
    code: { type: String, required: true, trim: true, uppercase: true, maxlength: 10 },
    name: { type: String, required: true, trim: true, maxlength: 80 },
    fromStation: { type: String, default: null, trim: true, maxlength: 60 },
    toStation: { type: String, default: null, trim: true, maxlength: 60 },
    durationMinutes: { type: Number, default: null, min: 1, max: 2880 },
    active: { type: Boolean, required: true, default: true },
    createdBy: { type: Schema.Types.ObjectId, default: null },
    createdByName: { type: String, default: null },
    createdByEmail: { type: String, default: null },
    createdByRole: { type: String, default: null },
    updatedBy: { type: Schema.Types.ObjectId, default: null },
    updatedByName: { type: String, default: null },
  },
  { collection: "trains", timestamps: true, versionKey: false },
);

trainSchema.index({ code: 1 }, { unique: true, name: "uniq_code" });
trainSchema.index({ createdBy: 1, createdAt: -1 }, { name: "by_creator" });
trainSchema.index({ active: 1 }, { name: "by_active" });

export const TrainModel = model<Train>("Train", trainSchema);
