<script lang="ts">
import { trapDialogFocus } from "../utils/dialogFocus";
import { defineComponent, type PropType } from "vue";
import { toDateInput, fromDateInput } from "../utils/dealRules";

export default defineComponent({
  props: {
    dealName: { type: String, required: true },
    dealId: { type: String, required: true },
    mode: { type: String as PropType<"follow-up" | "reopen">, required: true },
    initialDate: { type: String as PropType<string | null>, default: null },
  },
  emits: { save: (_date: string | null) => true, close: () => true },
  data() {
    return {
      date: toDateInput(this.initialDate),
      error: "",
      opener: null as HTMLElement | null,
    };
  },
  computed: {
    reopening(): boolean {
      return this.mode === "reopen";
    },
    title(): string {
      return this.reopening ? "Reopen deal?" : "Edit follow-up date";
    },
  },
  mounted() {
    this.opener =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    const dialog = this.$refs.dialog as HTMLDialogElement;
    dialog.showModal();
  },
  methods: {
    trapDialogFocus,
    close() {
      (this.$refs.dialog as HTMLDialogElement).close();
    },
    submit() {
      try {
        const date =
          this.date === toDateInput(this.initialDate)
            ? this.initialDate
            : fromDateInput(this.date);
        this.error = "";
        this.$emit("save", date);
        this.close();
      } catch {
        this.error = "Enter a valid follow-up date.";
      }
    },
    afterClose() {
      const opener = this.opener;
      this.$emit("close");
      this.$nextTick(() => {
        if (document.activeElement !== document.body) return;
        if (opener?.isConnected && !opener.matches(":disabled")) opener.focus();
        else document.getElementById("deals-table-region")?.focus();
      });
    },
  },
});
</script>

<template>
  <dialog
    @keydown="trapDialogFocus"
    ref="dialog"
    class="deal-edit-dialog"
    :aria-label="title"
    @close="afterClose"
  >
    <form @submit.prevent="submit">
      <h2>{{ title }}</h2>
      <p class="identity">{{ dealName }} · {{ dealId }}</p>
      <p v-if="reopening" class="description">
        This will reopen the closed deal at Negotiation. You may schedule a
        follow-up now or leave it empty.
      </p>
      <p v-else class="description">
        Set the next follow-up or clear the date. The current stage will not
        change.
      </p>
      <label :for="`follow-up-${dealId}`">Next follow-up date</label>
      <input :id="`follow-up-${dealId}`" v-model="date" type="date" autofocus />
      <button type="button" class="clear-date" @click="date = ''">
        Clear date
      </button>
      <p v-if="error" role="alert" class="error">{{ error }}</p>
      <div class="actions">
        <button type="button" @click="close">Cancel</button>
        <button type="submit" class="primary-button">
          {{ reopening ? "Confirm reopen" : "Save follow-up" }}
        </button>
      </div>
    </form>
  </dialog>
</template>

<style scoped>
.deal-edit-dialog {
  width: min(440px, calc(100vw - 32px));
  margin: auto;
  padding: 24px;
  color: #0f172a;
  border: 1px solid #e2e8f0;
  border-radius: 14px;
  background: white;
  box-shadow: 0 24px 64px #0f172a40;
  white-space: normal;
}
.deal-edit-dialog::backdrop {
  background: #0f172a80;
}
form {
  display: grid;
  gap: 12px;
}
h2 {
  font-size: 18px;
  margin: 0;
}
.identity {
  font-size: 12px;
  font-weight: 600;
  color: #475569;
}
.description {
  font-size: 13px;
  color: #475569;
  line-height: 1.5;
}
label {
  font-size: 12px;
  font-weight: 650;
}
input {
  width: 100%;
  min-height: 38px;
  padding: 8px;
  border: 1px solid #cbd5e1;
  border-radius: 7px;
  font: inherit;
}
.clear-date {
  justify-self: start;
  color: #1d4ed8;
  font-size: 12px;
  background: transparent;
  border: 0;
  padding: 2px;
  min-height: 28px;
}
.actions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  margin-top: 8px;
}
.error {
  color: #b91c1c;
  font-size: 12px;
}
</style>
