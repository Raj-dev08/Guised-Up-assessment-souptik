import { axiosInstance } from "../lib/axios";

export const api = {
    async register(name: string, email: string, password: string) {
        const { data } = await axiosInstance.post("/register", {
            name,
            email,
            password,
        });

        return data;
    },

    async login(email: string, password: string) {
        const { data } = await axiosInstance.post("/login", {
            email,
            password,
        });

        return data;
    },

    async logout() {
        const { data } = await axiosInstance.post("/logout");
        return data;
    },

    async getFeed(before?: string, limit = 20) {
        const { data } = await axiosInstance.get("/feed", {
            params: {
                ...(before ? { before } : {}),
                limit,
            },
        });
        // data shape: { posts, next_before, has_more }
        return data;
    },

    async searchPosts(query: string) {
        const { data } = await axiosInstance.get("/search", {
            params: { query },
        });

        return data;
    },

    async createPost(text: string, imageUrl?: string) {
        const { data } = await axiosInstance.post("/posts", {
            text,
            image_url: imageUrl ?? null,
        });

        return data;
    },

    async createInteraction(postId: number, type: "like" | "view") {
        const { data } = await axiosInstance.post("/interactions", {
            post_id: postId,
            type,
        });

        return data;
    },

    async getInteractions() {
        const res = await axiosInstance.get("/user/interactions");
        return res.data;
    }
};