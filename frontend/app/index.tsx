import { useEffect, useState } from "react";
import {
  View,
  Text,
  FlatList,
  ActivityIndicator,
} from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { router } from "expo-router";

import BottomNav from "@/components/BottomNav";
import FeedCard from "@/components/FeedCard";
import { API_URL } from "../services/api";

export default function Index() {
  const [loading, setLoading] = useState(true);
  const [posts, setPosts] = useState([]);

  useEffect(() => {
    checkAuth();
  }, []);

  async function checkAuth() {
    const token = await AsyncStorage.getItem("token");

    if (!token) {
      router.replace("/login");
      return;
    }

    try {
      const res = await fetch(`${API_URL}/feed`, {
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: "application/json",
        },
      });

      if (res.status === 401) {
        router.replace("/login");
        return;
      }

      const data = await res.json();

      setPosts(data);
    } catch (e) {
      console.log(e);
    }

    setLoading(false);
  }

  if (loading) {
    return (
      <View
        style={{
          flex: 1,
          justifyContent: "center",
          alignItems: "center",
        }}
      >
        <ActivityIndicator size="large" />
      </View>
    );
  }

  return (
    <View
      style={{
        flex: 1,
        backgroundColor: "#f5f5f5",
      }}
    >
      <View
        style={{
          paddingTop: 60,
          paddingHorizontal: 18,
          paddingBottom: 20,
          backgroundColor: "#fff",
          borderBottomWidth: 1,
          borderColor: "#eee",
        }}
      >
        <Text
          style={{
            fontSize: 28,
            fontWeight: "700",
          }}
        >
          Feed
        </Text>
      </View>

      <FlatList
        data={posts}
        keyExtractor={(_, i) => i.toString()}
        contentContainerStyle={{
          padding: 16,
        }}
        renderItem={({ item }) => <FeedCard post={item} />}
      />

      <BottomNav />
    </View>
  );
}