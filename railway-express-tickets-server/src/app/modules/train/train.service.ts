import { trainCollection, type ITrain } from "./train.model.ts";

// export const dummyTrains: ITrain[] = [
//   { _id: new ObjectId(), code: "701", name: "Suborno Express", active: true },
//   { _id: new ObjectId(), code: "702", name: "Mohanagar Provati", active: true },
//   { _id: new ObjectId(), code: "703", name: "Parabat Express", active: true },
//   { _id: new ObjectId(), code: "704", name: "Ekota Express", active: true },
//   { _id: new ObjectId(), code: "705", name: "Turna Nishita", active: false },
// ];

const loadAllTrains = async (): Promise<ITrain[]> => {
  const cursor = trainCollection.find<ITrain>({}).toArray();
  return cursor;
};
export default {
  loadAllTrains,
};
