import { Collection } from "mongodb";
import { getDb } from "../db/db"
import { OrchestratorState, OrchestratorStateSchema } from "./state"


export default class WorkflowStateManager {

  //function to get the states collection
  private async getCollection(): Promise<Collection<OrchestratorState>> {
    const db = await getDb();
    return db.collection<OrchestratorState>("states");
  }

  async getState(sessionId: string) {

    //get the states Collection
    const statesCollection = await this.getCollection();

    //return the existing state
    return statesCollection.findOne({
      sessionId
    });
  }

  async createState(customerId: string, sessionId: string) {
    
    // 1. Build and validate the initial state
    const initialState: OrchestratorState = OrchestratorStateSchema.parse({
      sessionId,
      customerId,
      currentIntent: null,
      workflowStatus: "IDLE",
      currentStep: null,
      collectedInformation: {},
      missingInformation: [],
      toolResults: {},
      messages: [],
    });

    // 2. Get the states collection
    const statesCollection = await this.getCollection();

    // 3. Insert and return the initial state
    await statesCollection.insertOne(initialState);
    return initialState;

  }

  async updateState(
    sessionId: string,
    updatedState: Partial<OrchestratorState>) {

    //get the states Collection
    const statesCollection = await this.getCollection();

    await statesCollection.updateOne(
      { sessionId },
      {
        $set: {
          ...updatedState,
          updatedAt: new Date()
        }
      }
    );
  }
}