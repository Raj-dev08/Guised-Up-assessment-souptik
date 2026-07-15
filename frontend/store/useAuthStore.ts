import { create } from "zustand";
import { ToastAndroid, Platform } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { axiosInstance } from "../lib/axios";

export interface User {
  id: number;
  name: string;
  email: string;
  interests?: string;
  created_at?: string;
  updated_at?: string;
}

type AuthState = {
  user: User | null;
  loading: boolean;
  isCheckingAuth: boolean;
  login: (data: { email: string; password: string }) => Promise<User | null>;
  register: (data: { name: string; email: string; password: string }) => Promise<User | null>;
  logout: () => Promise<boolean>;
  bootStrapCheckAuth: () => Promise<User | null>;
  updateUserInterests: (interests: string) => void;
};

const showToast = (message: string) => {
  if (Platform.OS === "android") {
    ToastAndroid.show(message, ToastAndroid.SHORT);
  } else {
    alert(message);
  }
};

export const useAuthStore = create<AuthState>((set, get) => ({
  user: null,
  loading: false,
  isCheckingAuth: false,

  login: async (data) => {
    set({ loading: true });
    try {
      const res = await axiosInstance.post("/login", data);

      const user = res.data.user;
      const token = res.data.token;

      set({ user });
      await AsyncStorage.setItem("token", token);
      await AsyncStorage.setItem("user", JSON.stringify(user));
      showToast("Login successful");
      return user;
    } catch (error: any) {
      const message =
        error?.response?.data?.message ||
        error?.message ||
        "Something went wrong";
      showToast(message);
      return null;
    } finally {
      set({ loading: false });
    }
  },

  register: async (data) => {
    set({ loading: true });
    try {
      const res = await axiosInstance.post("/register", data);
      const user = res.data.user;
      const token = res.data.token;

      set({ user });
      await AsyncStorage.setItem("token", token);
      await AsyncStorage.setItem("user", JSON.stringify(user));
      showToast("Registration successful");
      return user;
    } catch (error: any) {
      const message =
        error?.response?.data?.message ||
        error?.message ||
        "Something went wrong";
      showToast(message);
      return null;
    } finally {
      set({ loading: false });
    }
  },

  logout: async () => {
    set({ loading: true });
    try {
      await axiosInstance.post("/logout");
    } catch (error: any) {
      console.warn("Failed to call logout on backend, clearing locally", error);
    } finally {
      set({ user: null });
      await AsyncStorage.removeItem("token");
      await AsyncStorage.removeItem("user");
      showToast("Logout successful");
      set({ loading: false });
    }
    return true;
  },

  bootStrapCheckAuth: async () => {
    set({ isCheckingAuth: true });
    try {
      const token = await AsyncStorage.getItem("token");
      const userStr = await AsyncStorage.getItem("user");

      if (token && userStr) {
        const localUser = JSON.parse(userStr) as User;

        // Quietly test connection by calling /feed to check token validity
        try {
          await axiosInstance.get("/feed");
          set({ user: localUser });
          return localUser;
        } catch (tokenError: any) {
          // Token is invalid/expired (e.g. 401 response)
          if (tokenError.response?.status === 401) {
            await AsyncStorage.removeItem("token");
            await AsyncStorage.removeItem("user");
            set({ user: null });
            return null;
          }
          // Network issue or other temporary failure - keep session active offline
          set({ user: localUser });
          return localUser;
        }
      } else {
        set({ user: null });
        return null;
      }
    } catch (error: any) {
      set({ user: null });
      return null;
    } finally {
      set({ isCheckingAuth: false });
    }
  },

  updateUserInterests: (interests: string) => {
    const currentUser = get().user;
    if (currentUser) {
      const updatedUser = { ...currentUser, interests };
      set({ user: updatedUser });
      AsyncStorage.setItem("user", JSON.stringify(updatedUser)).catch((e) =>
        console.error("Failed to save updated interests to AsyncStorage", e)
      );
    }
  },
}));
