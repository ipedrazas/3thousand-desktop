import { invoke } from "@tauri-apps/api/core";

const API_BASE_URL = "https://3thousand.org";

export interface ApiError {
  status: number;
  message: string;
}

// eslint-disable-next-line @typescript-eslint/no-extraneous-class
export class ApiClient {
  private static async getAccessToken(): Promise<string | null> {
    try {
      return await invoke<string | null>("get_access_token");
    } catch {
      return null;
    }
  }

  private static async refreshAndGetToken(): Promise<string | null> {
    try {
      const auth = await invoke<{ access_token: string }>("refresh_token");
      return auth.access_token;
    } catch {
      return null;
    }
  }

  static async fetch<T>(
    endpoint: string,
    options: RequestInit = {},
  ): Promise<T> {
    let token = await this.getAccessToken();

    const makeRequest = async (
      accessToken: string | null,
    ): Promise<Response> => {
      const headers: HeadersInit = {
        "Content-Type": "application/json",
        ...(options.headers as Record<string, string> | undefined),
      };

      if (accessToken) {
        // eslint-disable-next-line @typescript-eslint/no-unnecessary-type-assertion
        (headers as Record<string, string>).Authorization =
          `Bearer ${accessToken}`;
      }

      return fetch(`${API_BASE_URL}${endpoint}`, {
        ...options,
        headers,
      });
    };

    let response = await makeRequest(token);

    // If unauthorized, try to refresh token and retry
    if (response.status === 401 && token) {
      token = await this.refreshAndGetToken();
      if (token) {
        response = await makeRequest(token);
      }
    }

    if (!response.ok) {
      const errorText = await response.text();
      const error: ApiError = {
        status: response.status,
        message:
          // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition
          errorText ??
          `Request failed with status ${response.status.toString()}`,
      };
      throw new Error(JSON.stringify(error));
    }

    return (await response.json()) as T;
  }

  static async get<T>(endpoint: string): Promise<T> {
    return this.fetch<T>(endpoint, { method: "GET" });
  }

  static async post<T>(endpoint: string, body?: unknown): Promise<T> {
    return this.fetch<T>(endpoint, {
      method: "POST",
      body: body ? JSON.stringify(body) : undefined,
    });
  }

  static async put<T>(endpoint: string, body?: unknown): Promise<T> {
    return this.fetch<T>(endpoint, {
      method: "PUT",
      body: body ? JSON.stringify(body) : undefined,
    });
  }

  static async delete(endpoint: string): Promise<void> {
    await this.fetch<never>(endpoint, { method: "DELETE" });
  }
}

// Story types from 3thousand.org API
export interface RemoteStory {
  id: string;
  title: string;
  content: string;
  author_id: string;
  author?: {
    id: string;
    username: string;
    display_name?: string;
  };
  privacy_level: string;
  word_count: number;
  version_number: number;
  created_at: string;
  updated_at: string;
  notes?: string;
  tags?: { id: string; name: string }[];
}

export interface RemoteNote {
  id: string;
  title: string;
  content: string;
  category: string;
  is_pinned: boolean;
  is_archived: boolean;
  word_count: number;
  created_at: string;
  updated_at: string;
}

export interface CreateStoryRequest {
  title: string;
  content?: string;
  privacy_level?: string;
  tags?: string[];
  notes?: string;
}

// API functions for stories
export const storiesApi = {
  getMyStories: (limit = 100, offset = 0) =>
    ApiClient.get<RemoteStory[]>(
      `/api/stories/my?limit=${String(limit)}&offset=${String(offset)}`,
    ),

  getSharedStories: (limit = 100, offset = 0) =>
    ApiClient.get<RemoteStory[]>(
      `/api/stories/shared?limit=${String(limit)}&offset=${String(offset)}`,
    ),

  getStory: (id: string) => ApiClient.get<RemoteStory>(`/api/stories/${id}`),

  createStory: (story: CreateStoryRequest) =>
    ApiClient.post<RemoteStory>("/api/stories", story),

  updateStory: (id: string, story: CreateStoryRequest) =>
    ApiClient.put<RemoteStory>(`/api/stories/${id}`, story),

  deleteStory: (id: string) => ApiClient.delete(`/api/stories/${id}`),
};

// API functions for notes
export const notesApi = {
  getNotes: (limit = 100, offset = 0) =>
    ApiClient.get<RemoteNote[]>(
      `/api/notes?limit=${String(limit)}&offset=${String(offset)}`,
    ),

  getNote: (id: string) => ApiClient.get<RemoteNote>(`/api/notes/${id}`),

  createNote: (note: { title: string; content?: string; category?: string }) =>
    ApiClient.post<RemoteNote>("/api/notes", note),

  updateNote: (
    id: string,
    note: { title?: string; content?: string; category?: string },
  ) => ApiClient.put<RemoteNote>(`/api/notes/${id}`, note),

  deleteNote: (id: string) => ApiClient.delete(`/api/notes/${id}`),
};
