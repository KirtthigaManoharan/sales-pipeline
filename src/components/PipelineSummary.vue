<script lang="ts">
import { defineComponent } from "vue";
import { mapStores } from "pinia";

import { usePipelineStore } from "../stores/pipelineStore";
import { PIPELINE_STAGES } from "../constants/pipeline";
import type { DealStage } from "../types/deal";

const STAGE_COLORS: Record<DealStage, string> = {
  "New Lead": "#64748B",
  Contacted: "#2563EB",
  "Demo Done": "#7C3AED",
  "Proposal Sent": "#B45309",
  Negotiation: "#0E7490",
  Won: "#15803D",
  Lost: "#DC2626",
};

export default defineComponent({
  name: "PipelineSummary",

  computed: {
    ...mapStores(usePipelineStore),

    stageCounts(): Record<DealStage, number> {
      const counts: Record<DealStage, number> = {
        "New Lead": 0,
        Contacted: 0,
        "Demo Done": 0,
        "Proposal Sent": 0,
        Negotiation: 0,
        Won: 0,
        Lost: 0,
      };

      for (const deal of this.pipelineStore.dealsById.values()) {
        counts[deal.stage]++;
      }

      return counts;
    },

    stageCards() {
      return PIPELINE_STAGES.map((stage) => ({
        stage,
        count: this.stageCounts[stage],
        color: STAGE_COLORS[stage],
      }));
    },

    isStageFilterDisabled(): boolean {
      return this.pipelineStore.isLoading || this.pipelineStore.isBulkUpdating;
    },
  },

  methods: {
    isStageSelected(stage: DealStage): boolean {
      return this.pipelineStore.filters.stages.includes(stage);
    },

    selectStage(stage: DealStage): void {
      const currentStages = this.pipelineStore.filters.stages;

      const isOnlySelectedStage =
        currentStages.length === 1 && currentStages.includes(stage);

      this.pipelineStore.setFilters({
        stages: isOnlySelectedStage ? [] : [stage],
      });
    },

    clearStageFilter(): void {
      this.pipelineStore.setFilters({
        stages: [],
      });
    },
  },
});
</script>

<template>
  <section class="pipeline-summary" aria-label="Pipeline stage summary">
    <button
      v-for="card in stageCards"
      :key="card.stage"
      type="button"
      class="stage-card"
      :class="{ selected: isStageSelected(card.stage) }"
      :style="{ '--stage-color': card.color }"
      :aria-pressed="isStageSelected(card.stage)"
      :disabled="isStageFilterDisabled"
      :title="`Filter by ${card.stage}`"
      @click="selectStage(card.stage)"
    >
      <span class="stage-label">
        <span class="stage-dot" aria-hidden="true"></span>
        {{ card.stage }}
      </span>

      <strong class="stage-count">
        {{ card.count.toLocaleString() }}
      </strong>

      <span class="stage-percentage">
        {{
          pipelineStore.totalDeals
            ? ((card.count / pipelineStore.totalDeals) * 100).toFixed(1)
            : "0.0"
        }}% of total
      </span>

      <span class="stage-share" aria-hidden="true">
        <span
          class="stage-share-fill"
          :style="{
            width:
              (pipelineStore.totalDeals
                ? (card.count / pipelineStore.totalDeals) * 100
                : 0) + '%',
          }"
        ></span>
      </span>
    </button>

    <button
      type="button"
      class="stage-card total-card"
      :aria-pressed="pipelineStore.filters.stages.length === 0"
      :disabled="isStageFilterDisabled"
      title="Clear stage filter"
      @click="clearStageFilter"
    >
      <span class="stage-label">Total Deals</span>

      <strong class="stage-count">
        {{ pipelineStore.totalDeals.toLocaleString() }}
      </strong>

      <span class="stage-percentage">All pipeline stages</span>
    </button>
  </section>
</template>

<style scoped>
.pipeline-summary {
  display: grid;
  grid-template-columns: repeat(8, minmax(0, 1fr));
  gap: 12px;
}

.stage-card {
  --stage-color: #0f172a;

  position: relative;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  justify-content: center;
  gap: 9px;
  min-width: 0;
  min-height: 110px;
  padding: 16px 13px;
  overflow: hidden;
  text-align: left;
  background: var(--color-surface);
  border: 1px solid var(--color-border);
  border-radius: 9px;
  transition:
    border-color 150ms ease,
    background-color 150ms ease,
    box-shadow 150ms ease;
}

.stage-card::before {
  content: "";
  position: absolute;
  inset: 0 0 auto;
  height: 3px;
  background: var(--stage-color);
}

.stage-card:hover:not(:disabled),
.stage-card.selected {
  background: #f8fafc;
  border-color: var(--stage-color);
  box-shadow: 0 2px 6px rgb(15 23 42 / 6%);
}

.stage-card.selected {
  box-shadow: inset 0 0 0 1px var(--stage-color);
}

.stage-label {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  font-weight: 600;
  color: var(--stage-color);
}

.stage-dot {
  width: 7px;
  height: 7px;
  flex-shrink: 0;
  border-radius: 50%;
  background: var(--stage-color);
}

.stage-count {
  font-size: clamp(20px, 1.8vw, 28px);
  line-height: 1.1;
  font-weight: 700;
  letter-spacing: -0.7px;
  font-variant-numeric: tabular-nums;
  color: #0f172a;
}

.stage-percentage {
  font-size: 11px;
  color: var(--color-muted);
}

.total-card {
  background: #edf2f7;
}

.pipeline-summary {
  display: grid;
  grid-template-columns: repeat(8, minmax(0, 1fr));
  gap: 10px;
  align-items: stretch;
}
.pipeline-summary .stage-card,
.pipeline-summary .total-card {
  position: relative;
  width: 100%;
  min-width: 0;
  min-height: 118px;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  justify-content: flex-start;
  gap: 7px;
  text-align: left;
  padding: 13px 12px 12px;
  border: 1px solid #e2e8f0;
  border-top: 3px solid var(--stage-color, #94a3b8);
  background: #fff;
  border-radius: 12px;
  box-shadow: 0 2px 5px #0f172a07;
  color: #0f172a;
  cursor: pointer;
  transition:
    background-color 150ms ease,
    box-shadow 150ms ease,
    transform 150ms ease,
    border-color 150ms ease;
}
.pipeline-summary .stage-card:hover:not(:disabled) {
  transform: translateY(-2px);
  box-shadow: 0 6px 16px #0f172a10;
  border-color: var(--stage-color, #94a3b8);
}
.pipeline-summary .stage-card.selected,
.pipeline-summary .stage-card[aria-pressed="true"] {
  background: color-mix(in srgb, var(--stage-color, #2563eb) 6%, white);
  border-color: var(--stage-color, #2563eb);
  box-shadow: inset 0 0 0 1px var(--stage-color, #2563eb);
}
.pipeline-summary .stage-card:disabled,
.pipeline-summary .total-card:disabled {
  cursor: not-allowed;
  opacity: 0.75;
}
.pipeline-summary .stage-label {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  line-height: 1.3;
  font-weight: 650;
  color: #475569;
  min-height: 24px;
}
.pipeline-summary .stage-dot {
  width: 8px;
  height: 8px;
  flex-shrink: 0;
  border-radius: 50%;
  background: var(--stage-color, #94a3b8);
}
.pipeline-summary .stage-count {
  color: #0f172a;
  font-size: clamp(21px, 2vw, 29px);
  font-weight: 700;
  letter-spacing: -0.045em;
  line-height: 1.08;
  font-variant-numeric: tabular-nums;
}
.pipeline-summary .stage-percentage {
  font-size: 11px;
  line-height: 1.4;
  font-weight: 500;
  color: #64748b;
}
.pipeline-summary .stage-share {
  display: block;
  margin-top: auto;
  width: 100%;
  height: 4px;
  background: #eef2f7;
  border-radius: 999px;
  overflow: hidden;
}
.pipeline-summary .stage-share-fill {
  display: block;
  height: 100%;
  border-radius: inherit;
  background: var(--stage-color, #2563eb);
}
.pipeline-summary .total-card {
  --stage-color: #60a5fa;
  color: #1e3a8a;
  background: #f8faff;
  border: 1px solid #dbe6f6;
  border-top: 3px solid #2563eb;
  box-shadow: 0 2px 6px #1e3a8a08;
}
.pipeline-summary .total-card::before {
  display: none;
}

.pipeline-summary .total-card:hover:not(:disabled) {
  background: #f0f6ff;
  border-color: #93c5fd;
}

.pipeline-summary .total-card.selected,
.pipeline-summary .total-card[aria-pressed="true"] {
  background: #eff6ff;
  border-color: #93c5fd;
  border-top-color: #60a5fa;
  box-shadow: inset 0 0 0 1px #bfdbfe;
}

.pipeline-summary .total-card .stage-count {
  color: #1e3a8a;
}

.pipeline-summary .total-card .stage-label {
  color: #334155;
}

.pipeline-summary .total-card .stage-percentage {
  color: #64748b;
}

.pipeline-summary .total-card .stage-dot {
  background: #2563eb;
}

.pipeline-summary .total-card .stage-share {
  background: #dbeafe;
}

.pipeline-summary .total-card .stage-share-fill {
  background: #2563eb;
}

@media (max-width: 1199px) {
  .pipeline-summary {
    grid-template-columns: repeat(4, minmax(0, 1fr));
  }
}
@media (max-width: 640px) {
  .pipeline-summary {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .pipeline-summary .stage-card,
  .pipeline-summary .total-card {
    min-height: 106px;
  }
}
@media (prefers-reduced-motion: reduce) {
  .pipeline-summary .stage-card,
  .pipeline-summary .total-card {
    transition: none;
  }
  .pipeline-summary .stage-card:hover:not(:disabled) {
    transform: none;
  }
}

@media (max-width: 1100px) {
  .pipeline-summary {
    grid-template-columns: repeat(4, minmax(0, 1fr));
  }
}

@media (max-width: 600px) {
  .pipeline-summary {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 10px;
  }
}
</style>
