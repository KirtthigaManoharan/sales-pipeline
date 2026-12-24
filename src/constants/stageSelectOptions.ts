import { PIPELINE_STAGES } from "./pipeline";
import type { DealStage } from "../types/deal";

const colors: Record<DealStage, [string, string]> = {
  "New Lead": ["#475569", "#f1f5f9"],
  Contacted: ["#1d4ed8", "#dbeafe"],
  "Demo Done": ["#6d28d9", "#ede9fe"],
  "Proposal Sent": ["#92400e", "#fef3c7"],
  Negotiation: ["#155e75", "#cffafe"],
  Won: ["#166534", "#dcfce7"],
  Lost: ["#b91c1c", "#fee2e2"],
};

export const STAGE_OPTIONS = Object.freeze(
  PIPELINE_STAGES.map((stage) => ({
    value: stage,
    label: stage,
    color: colors[stage][0],
    background: colors[stage][1],
  })),
);
