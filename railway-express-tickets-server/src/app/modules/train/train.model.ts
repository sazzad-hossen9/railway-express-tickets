import { db } from "../../config/db.ts";
// import { Collection } from "./../../../../node_modules/mongodb/src/collection";
import type { ObjectId } from "mongodb";

export interface ITrain {
  _id: ObjectId;
  code: string; // unique, e.g. "701"
  name: string;
  active: boolean;
}

export const trainCollection = db.collection("trains");
