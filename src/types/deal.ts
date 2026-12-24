import type { PIPELINE_STAGES } from "../constants/pipeline";

export type DealStage = (typeof PIPELINE_STAGES)[number];

export interface Deal {
  id: string;
  name: string;
  company: string;
  value: number;
  licences: number;
  ownerId: string;
  stage: DealStage;
  nextFollowUpAt: string | null;
  createdAt: string;
  updatedAt: string;
  updatedBy: string;
  version: number;
}
