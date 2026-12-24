<script lang="ts">
import { defineComponent, type PropType } from "vue";
import type { User } from "../types/user";
import StyledSelect from "./StyledSelect.vue";

export default defineComponent({
  components: { StyledSelect },
  props: {
    users: { type: Array as PropType<readonly User[]>, required: true },
    currentUserId: { type: String, required: true },
    disabled: Boolean,
  },
  emits: { change: (_userId: string) => true },
  computed: {
    options() {
      return this.users.map((user) => ({
        value: user.id,
        label: user.name,
        initials: user.name
          .trim()
          .split(/\s+/)
          .slice(0, 2)
          .map((part) => part.charAt(0))
          .join("")
          .toUpperCase(),
      }));
    },
  },
  methods: {
    changeUser(userId: string) {
      if (
        userId !== this.currentUserId &&
        this.users.some((user) => user.id === userId)
      ) {
        this.$emit("change", userId);
      }
    },
  },
});
</script>

<template>
  <StyledSelect
    variant="user"
    :value="currentUserId"
    :options="options"
    :disabled="disabled"
    accessibleLabel="Current salesperson"
    @change="changeUser"
  />
</template>
