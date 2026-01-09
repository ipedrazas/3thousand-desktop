import { create } from "zustand";
import { invoke } from "@tauri-apps/api/core";

export interface User {
  id: string;
  username: string;
  email: string;
  display_name?: string;
  bio?: string;
  profile_image_url?: string;
}

export interface StoredAuth {
  access_token: string;
  refresh_token: string;
  expires_at: number;
  user: User;
}

interface AuthState {
  isLoggedIn: boolean;
  user: User | null;
  isLoading: boolean;
  error: string | null;
  cloudProjectPath: string | null;

  // Actions
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  refreshToken: () => Promise<void>;
  checkAuth: () => Promise<void>;
  clearError: () => void;
  ensureCloudProject: () => Promise<string | null>;
}

export const useAuthStore = create<AuthState>()((set, get) => ({
  isLoggedIn: false,
  user: null,
  isLoading: false,
  error: null,
  cloudProjectPath: null,

  login: async (email: string, password: string) => {
    set({ isLoading: true, error: null });

    try {
      const auth = await invoke<StoredAuth>("login", { email, password });
      set({
        isLoggedIn: true,
        user: auth.user,
        isLoading: false,
        error: null,
      });

      // Create cloud project after successful login
      const userName = auth.user.display_name ?? auth.user.username ?? "User";
      try {
        const projectPath = await invoke<string>("create_cloud_project", {
          userId: auth.user.id,
          userName,
        });
        set({ cloudProjectPath: projectPath });
      } catch {
        // Don't fail login if cloud project creation fails
        console.error("Failed to create cloud project");
      }
    } catch (error) {
      const errorMessage = typeof error === "string" ? error : "Login failed";
      set({
        isLoggedIn: false,
        user: null,
        isLoading: false,
        error: errorMessage,
      });
      throw new Error(errorMessage);
    }
  },

  logout: async () => {
    set({ isLoading: true });

    try {
      await invoke("logout");
    } catch {
      // Ignore errors during logout
    }

    set({
      isLoggedIn: false,
      user: null,
      isLoading: false,
      error: null,
      cloudProjectPath: null,
    });
  },

  refreshToken: async () => {
    try {
      const auth = await invoke<StoredAuth>("refresh_token");
      set({
        isLoggedIn: true,
        user: auth.user,
      });
    } catch {
      // If refresh fails, log the user out
      set({
        isLoggedIn: false,
        user: null,
      });
    }
  },

  checkAuth: async () => {
    set({ isLoading: true });

    try {
      const auth = await invoke<StoredAuth | null>("get_stored_auth");

      if (auth) {
        set({
          isLoggedIn: true,
          user: auth.user,
          isLoading: false,
        });
      } else {
        // Token might be expired, try to refresh
        try {
          const refreshedAuth = await invoke<StoredAuth>("refresh_token");
          set({
            isLoggedIn: true,
            user: refreshedAuth.user,
            isLoading: false,
          });
        } catch {
          set({
            isLoggedIn: false,
            user: null,
            isLoading: false,
          });
        }
      }
    } catch {
      set({
        isLoggedIn: false,
        user: null,
        isLoading: false,
      });
    }
  },

  clearError: () => {
    set({ error: null });
  },

  ensureCloudProject: async () => {
    const { user, cloudProjectPath } = get();

    // Return existing path if we have it
    if (cloudProjectPath) {
      return cloudProjectPath;
    }

    // Can't create without a user
    if (!user) {
      return null;
    }

    try {
      // Check if it exists first
      const existingPath = await invoke<string | null>("cloud_project_exists");
      if (existingPath) {
        set({ cloudProjectPath: existingPath });
        return existingPath;
      }

      // Create it
      const userName = user.display_name ?? user.username ?? "User";
      const projectPath = await invoke<string>("create_cloud_project", {
        userId: user.id,
        userName,
      });
      set({ cloudProjectPath: projectPath });
      return projectPath;
    } catch {
      console.error("Failed to ensure cloud project");
      return null;
    }
  },
}));

// Initialize auth state on app load
export async function initializeAuth() {
  await useAuthStore.getState().checkAuth();

  // If logged in, ensure cloud project exists
  if (useAuthStore.getState().isLoggedIn) {
    await useAuthStore.getState().ensureCloudProject();
  }
}
