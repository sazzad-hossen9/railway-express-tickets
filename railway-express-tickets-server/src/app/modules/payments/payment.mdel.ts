import type { ObjectId } from "mongodb";
import { db } from "../../config/db.ts";

export type PaymentStatus =
  | "INITIATED"
  | "PENDING"
  | "SUCCESS"
  | "FAILED"
  | "CANCELLED"
  | "EXPIRED"
  | "EXCEPTION"
  | "REFUNDED"
  | "PARTIALLY_REFUNDED";

export interface IPayment {
  _id: ObjectId;
  bookingId: ObjectId;
  userId: ObjectId | string;
  tranId: string; // ≤30, unique
  attempt: number;
  amountPoisha: number;
  currency: "BDT";
  status: PaymentStatus;
  gatewayUrl?: string;
  sessionKey?: string;
  valId?: string; // না থাকলে ফিল্ডটাই রাখবে না, null দেবে না
  bankTranId?: string;
  cardType?: string;
  storeAmountPoisha?: number;
  gatewayStatus?: string;
  riskLevel?: number;
  failureReason?: string;
  rawCallback?: Record<string, unknown>; // সর্বোচ্চ 8 KB, কার্ড ফিল্ড বাদ
  validatedAt?: Date;
  paidAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

export const paymentsCollection = db.collection<IPayment>("payments");
