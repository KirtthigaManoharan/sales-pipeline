import { defineStore } from "pinia";

import { getUsers } from "../services/mockApi";
import { setTeammateSimulationConfig } from "../services/teammateSimulator";

import type { User } from "../types/user";

interface UserState {
  users: User[];
  currentUserId: string;
  isLoading: boolean;
  error: string | null;
}

export const useUserStore = defineStore("user", {
  state: (): UserState => ({
    users: [],
    currentUserId: "user-1",
    isLoading: false,
    error: null,
  }),

  getters: {
    currentUser(state): User | undefined {
      return state.users.find((user) => user.id === state.currentUserId);
    },

    teammates(state): User[] {
      return state.users.filter((user) => user.id !== state.currentUserId);
    },
  },

  actions: {
    async loadUsers(): Promise<void> {
      this.isLoading = true;
      this.error = null;

      try {
        const response = await getUsers();

        if (!response.success) {
          this.error = response.error.message;
          return;
        }

        this.users = response.data;
      } catch (error) {
        this.error =
          error instanceof Error ? error.message : "Failed to load users";
      } finally {
        this.isLoading = false;
      }
    },

    switchUser(userId: string): void {
      const userExists = this.users.some((user) => user.id === userId);

      if (!userExists) {
        throw new Error("Invalid user ID");
      }

      if (this.currentUserId === userId) return;

      setTeammateSimulationConfig({
        currentUserId: userId,
      });

      this.currentUserId = userId;
    },
  },
});
