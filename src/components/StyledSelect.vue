<script lang="ts">
import { defineComponent, type PropType } from "vue";
import {
  SelectRoot,
  SelectTrigger,
  SelectValue,
  SelectPortal,
  SelectContent,
  SelectViewport,
  SelectItem,
  SelectItemText,
  SelectItemIndicator,
  SelectScrollUpButton,
  SelectScrollDownButton,
} from "reka-ui";

interface SelectOption {
  value: string;
  label: string;
  color?: string;
  background?: string;
  initials?: string;
}

export default defineComponent({
  components: {
    SelectRoot,
    SelectTrigger,
    SelectValue,
    SelectPortal,
    SelectContent,
    SelectViewport,
    SelectItem,
    SelectItemText,
    SelectItemIndicator,
    SelectScrollUpButton,
    SelectScrollDownButton,
  },
  props: {
    value: { type: String, required: true },
    options: {
      type: Array as PropType<readonly SelectOption[]>,
      required: true,
    },
    accessibleLabel: { type: String, required: true },
    placeholder: { type: String, default: "Choose an option" },
    variant: {
      type: String as PropType<"stage" | "user" | "plain">,
      default: "user",
    },
    disabled: Boolean,
  },
  emits: {
    change: (_value: string) => true,
  },
  data() {
    return { isOpen: false };
  },
  computed: {
    selectedOption(): SelectOption | undefined {
      return this.options.find((option) => option.value === this.value);
    },
  },
  watch: {
    disabled(value: boolean) {
      if (value) this.isOpen = false;
    },
  },
  methods: {
    onValueChange(value: unknown) {
      if (
        this.disabled ||
        typeof value !== "string" ||
        value === this.value ||
        !this.options.some((option) => option.value === value)
      )
        return;
      this.$emit("change", value);
    },
  },
});
</script>

<template>
  <SelectRoot
    :model-value="value"
    v-model:open="isOpen"
    :disabled="disabled"
    @update:model-value="onValueChange"
  >
    <SelectTrigger
      class="styled-select-trigger"
      :class="`styled-select-trigger--${variant}`"
      :aria-label="`${accessibleLabel}: ${selectedOption?.label ?? placeholder}`"
      :style="{
        '--option-ink': selectedOption?.color ?? '#475569',
        '--option-tint': selectedOption?.background ?? '#ffffff',
      }"
    >
      <span
        v-if="variant === 'stage' && selectedOption"
        class="option-dot"
        aria-hidden="true"
      ></span>
      <SelectValue class="trigger-value" :placeholder="placeholder">
        {{ selectedOption?.label ?? placeholder }}
      </SelectValue>
      <span class="select-chevron" aria-hidden="true"></span>
    </SelectTrigger>

    <!-- Only mount the options when the menu is opened. With up to 200 visible
         rows, this avoids keeping seven option components mounted in every row. -->
    <SelectPortal v-if="isOpen">
      <SelectContent
        class="styled-select-menu"
        :class="`styled-select-menu--${variant}`"
        position="popper"
        side="bottom"
        align="start"
        :side-offset="6"
        :collision-padding="12"
      >
        <SelectScrollUpButton class="select-scroll">
          <span class="scroll-chevron up" aria-hidden="true"></span>
        </SelectScrollUpButton>
        <SelectViewport class="select-viewport">
          <SelectItem
            v-for="option in options"
            :key="option.value"
            :value="option.value"
            :text-value="option.label"
            class="styled-select-option"
            :style="{
              '--option-ink': option.color ?? '#475569',
              '--option-tint': option.background ?? '#f1f5f9',
            }"
          >
            <span
              v-if="variant === 'stage'"
              class="option-dot menu-dot"
              aria-hidden="true"
            ></span>
            <span
              v-else-if="variant === 'user'"
              class="option-avatar"
              aria-hidden="true"
              >{{ option.initials }}</span
            >
            <SelectItemText class="option-label">{{
              option.label
            }}</SelectItemText>
            <SelectItemIndicator class="option-check" aria-hidden="true"
              >✓</SelectItemIndicator
            >
          </SelectItem>
        </SelectViewport>
        <SelectScrollDownButton class="select-scroll">
          <span class="scroll-chevron" aria-hidden="true"></span>
        </SelectScrollDownButton>
      </SelectContent>
    </SelectPortal>
  </SelectRoot>
</template>

<style scoped>
.styled-select-trigger {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  text-align: left;
  min-width: 0;
  min-height: 34px;
  padding: 6px 10px;
  /* border: 1px solid #d9e2ec; */
  /* border-radius: 8px; */
  border: none;
  color: #1e293b;
  background: #fff;
  font-family: inherit;
  font-size: 12px;
  font-weight: 600;
  line-height: 1.4;
  cursor: pointer;
  vertical-align: middle;
  transition:
    border-color 120ms ease,
    box-shadow 120ms ease;
}
.styled-select-trigger--stage {
  width: 150px;
  background: var(--option-tint);
  color: var(--option-ink);
  border-color: color-mix(in srgb, var(--option-ink) 18%, transparent);
}
.styled-select-trigger--plain {
  width: 172px;
  border: 1px solid #cbd5e1;
  border-radius: 7px;
  background: #fff;
}
.styled-select-trigger--user {
  width: 165px;
  min-height: 36px;
}
.styled-select-trigger:hover:not(:disabled),
.styled-select-trigger[data-state="open"] {
  border-color: #93c5fd;
}
.styled-select-trigger:focus-visible {
  outline: 2px solid #2563eb;
  outline-offset: 2px;
}
.styled-select-trigger:disabled,
.styled-select-trigger[data-disabled] {
  opacity: 0.65;
  cursor: not-allowed;
}
.trigger-value {
  flex: 1;
  min-width: 0;
  text-overflow: ellipsis;
  overflow: hidden;
  white-space: nowrap;
}
.option-dot {
  display: inline-block;
  flex: 0 0 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--option-ink);
}
.select-chevron,
.scroll-chevron {
  flex-shrink: 0;
  width: 6px;
  height: 6px;
  border-right: 1.5px solid currentColor;
  border-bottom: 1.5px solid currentColor;
  transform: translateY(-2px) rotate(45deg);
  transition: transform 120ms ease;
}
.styled-select-trigger[data-state="open"] .select-chevron,
.scroll-chevron.up {
  transform: translateY(2px) rotate(225deg);
}

.styled-select-option {
  display: flex;
  align-items: center;
  gap: 9px;
  padding: 8px 10px;
  min-height: 34px;
  border-radius: 6px;
  cursor: pointer;
  outline: none;
  user-select: none;
  font-size: 12px;
  line-height: 1.4;
  font-weight: 500;
}
.styled-select-option[data-state="checked"] {
  background: #eff6ff;
  color: #1d4ed8;
  font-weight: 650;
}
.styled-select-option[data-highlighted] {
  background: #e8f0fe;
  color: #1e3a8a;
  box-shadow: inset 0 0 0 1px #bfdbfe;
}
.styled-select-option[data-disabled] {
  opacity: 0.5;
  cursor: not-allowed;
}
.menu-dot {
  flex-basis: 8px;
  height: 8px;
}
.option-label {
  flex: 1;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.option-avatar {
  display: grid;
  place-items: center;
  flex: 0 0 26px;
  height: 26px;
  border-radius: 50%;
  background: #eef2ff;
  color: #4338ca;
  font-size: 10px;
  font-weight: 700;
}
.option-check {
  color: #2563eb;
  flex-shrink: 0;
  margin-left: auto;
  font-size: 14px;
  font-weight: 700;
}
.select-scroll {
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 22px;
  flex-shrink: 0;
  background: #f8fafc;
  color: #64748b;
  cursor: default;
}
:global(.styled-select-menu) {
  z-index: 1000;
  display: flex;
  flex-direction: column;
  width: max(184px, var(--reka-select-trigger-width, 184px));
  max-width: 280px;
  max-height: min(340px, var(--reka-select-content-available-height, 340px));
  overflow: hidden;
  box-sizing: border-box;
  background: #ffffff;
  border: 1px solid #dbe3ed;
  border-radius: 10px;
  box-shadow:
    0 12px 32px #0f172a22,
    0 3px 8px #0f172a0a;
  color: #1e293b;
  font-family: inherit;
}

:global(.styled-select-menu--user) {
  width: 230px;
  max-height: min(330px, var(--reka-select-content-available-height, 330px));
}

:global(.styled-select-menu .select-viewport) {
  flex: 1 1 auto;
  min-height: 0;
  padding: 5px;
  overflow-y: auto;
  overscroll-behavior: contain;
}
@media (prefers-reduced-motion: reduce) {
  .styled-select-trigger,
  .select-chevron {
    transition: none;
  }
}
@media (forced-colors: active) {
  .styled-select-option[data-highlighted] {
    outline: 2px solid Highlight;
    outline-offset: -2px;
  }
}
</style>
