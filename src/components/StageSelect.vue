<script lang="ts">
import { defineComponent, type PropType } from "vue";
import { PIPELINE_STAGES } from "../constants/pipeline";
import type { DealStage } from "../types/deal";
import StyledSelect from "./StyledSelect.vue";
import { STAGE_OPTIONS } from "../constants/stageSelectOptions";

export default defineComponent({
  components: { StyledSelect },
  props: {
    stage: { type: String as PropType<DealStage>, required: true },
    dealName: { type: String, required: true },
    disabled: Boolean,
  },
  emits: { change: (_stage: DealStage) => true },
  data: () => ({ options: STAGE_OPTIONS }),
  methods: {
    changeStage(value: string) {
      const stage = value as DealStage;
      if (PIPELINE_STAGES.includes(stage) && stage !== this.stage)
        this.$emit("change", stage);
    },
  },
});
</script>

<template>
  <StyledSelect
    variant="stage"
    :value="stage"
    :options="options"
    :accessibleLabel="`Stage for ${dealName}`"
    :disabled="disabled"
    @change="changeStage"
  />
</template>
