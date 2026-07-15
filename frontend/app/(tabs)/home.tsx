import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  View,
  Text,
  FlatList,
  StyleSheet,
  ActivityIndicator,
  TouchableOpacity,
  Image,
  RefreshControl,
  SafeAreaView,
  TextInput,
  ViewToken,
  Keyboard,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { api } from "@/services/api";
import { useAuthStore } from "../../store/useAuthStore";

// ─── Types ────────────────────────────────────────────────────────────────────

interface Post {
  id: number;
  user_id: number;
  text: string;
  image_url: string | null;
  authenticity_score: number;
  feed_score?: number;
  created_at: string;
  user: {
    name: string;
    email: string;
  };
}

// ─── Pure helpers ─────────────────────────────────────────────────────────────

const getAuthenticityColor = (score: number) => {
  if (score >= 7) return "#10B981";
  if (score >= 4) return "#F59E0B";
  return "#EF4444";
};

const getRelativeTime = (dateString: string) => {
  const now = new Date();
  const created = new Date(dateString);
  const diffMs = now.getTime() - created.getTime();
  const diffMins = Math.floor(diffMs / 60000);
  const diffHours = Math.floor(diffMins / 60);
  const diffDays = Math.floor(diffHours / 24);

  if (diffMins < 1) return "Just now";
  if (diffMins < 60) return `${diffMins}m ago`;
  if (diffHours < 24) return `${diffHours}h ago`;
  return `${diffDays}d ago`;
};

// ─── FeedItem (memoised) ─────────────────────────────────────────────────────

interface FeedItemProps {
  item: Post;
  isLiked: boolean;
  onLike: (postId: number) => void;
}

const FeedItem = React.memo(
  ({ item, isLiked, onLike }: FeedItemProps) => {
    const authColor = getAuthenticityColor(item.authenticity_score);

    return (
      <View style={styles.card}>
        {/* Header */}
        <View style={styles.cardHeader}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>
              {item.user?.name ? item.user.name.charAt(0).toUpperCase() : "U"}
            </Text>
          </View>
          <View style={styles.headerInfo}>
            <Text style={styles.userName}>{item.user?.name || "Anonymous"}</Text>
            <Text style={styles.timeText}>{getRelativeTime(item.created_at)}</Text>
          </View>
          {item.feed_score !== undefined && (
            <View style={styles.scoreBadge}>
              <Text style={styles.scoreBadgeLabel}>Rank:</Text>
              <Text style={styles.scoreBadgeValue}>{item.feed_score}</Text>
            </View>
          )}
        </View>

        {/* Body */}
        <Text style={styles.postText}>{item.text}</Text>
        {item.image_url ? (
          <Image
            source={{ uri: item.image_url }}
            style={styles.postImage}
            resizeMode="cover"
          />
        ) : null}

        <View style={styles.divider} />

        {/* Footer */}
        <View style={styles.cardFooter}>
          <View style={styles.authScoreContainer}>
            <Ionicons name="shield-checkmark" size={16} color={authColor} />
            <Text style={[styles.authScoreText, { color: authColor }]}>
              Authenticity: {item.authenticity_score.toFixed(1)}/10
            </Text>
          </View>

          <TouchableOpacity
            style={styles.likeButton}
            onPress={() => onLike(item.id)}
            disabled={isLiked}
          >
            <Ionicons
              name={isLiked ? "heart" : "heart-outline"}
              size={20}
              color={isLiked ? "#EF4444" : "#6B7280"}
            />
            <Text style={[styles.likeText, isLiked && styles.likedText]}>
              {isLiked ? "Liked" : "Like"}
            </Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  },
  (prev, next) => prev.item === next.item && prev.isLiked === next.isLiked
);

// ─── Page size (must match backend default / max) ─────────────────────────────
const PAGE_SIZE = 20;

// ─── Home Screen ──────────────────────────────────────────────────────────────

export default function Home() {
  // ── Feed state (cursor-based) ───────────────────────────────────────────────
  const [posts, setPosts] = useState<Post[]>([]);
  const [nextBefore, setNextBefore] = useState<string | null>(null); // ISO cursor
  const [hasMore, setHasMore] = useState(true);
  const [feedLoading, setFeedLoading] = useState(true);
  const [feedError, setFeedError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  // Guard: prevent concurrent requests
  const isFetchingRef = useRef(false);

  // ── Search state ─────────────────────────────────────────────────────────────
  const [searchQuery, setSearchQuery] = useState("");
  const [isSearchActive, setIsSearchActive] = useState(false);
  const [searchResults, setSearchResults] = useState<Post[]>([]);
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const searchDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // ── Interaction state ─────────────────────────────────────────────────────
  const { updateUserInterests } = useAuthStore();
  const [likedState, setLikedState] = useState<Record<number, boolean>>({});
  const viewedPostIdsRef = useRef<Set<number>>(new Set());

  // ── Core feed fetch (cursor-aware) ─────────────────────────────────────────
  /**
   * @param cursor  pass `undefined` to start from the top (fresh load / refresh)
   *                pass `nextBefore` value to append the next page
   */
  const fetchPage = useCallback(
    async (cursor?: string) => {
      if (isFetchingRef.current) return;
      isFetchingRef.current = true;

      const isFirst = cursor === undefined;
      if (isFirst) setFeedLoading(true);
      else setLoadingMore(true);
      setFeedError(null);

      try {
        const [feed, interactions] = await Promise.all([
          api.getFeed(cursor, PAGE_SIZE),
          // Only refetch interaction history on a fresh load, not on pagination
          isFirst ? api.getInteractions() : Promise.resolve(null),
        ]);

        const incoming: Post[] = feed.posts ?? [];

        setPosts((prev) => {
          if (isFirst) return incoming;

          const existingIds = new Set(prev.map((p) => p.id));

          const uniqueIncoming = incoming.filter(
            (post) => !existingIds.has(post.id)
          );

          return [...prev, ...uniqueIncoming];
        });
        setNextBefore(feed.next_before ?? null);
        setHasMore(feed.has_more ?? false);

        if (interactions) {
          const likes: Record<number, boolean> = {};
          interactions.interactions.forEach((i: any) => {
            if (i.type === "like") likes[i.post_id] = true;
            else if (i.type === "view") viewedPostIdsRef.current.add(i.post_id);
          });
          setLikedState(likes);
        }
      } catch (e: any) {
        setFeedError(e?.message || "Failed to load feed. Pull down to retry.");
      } finally {
        setFeedLoading(false);
        setLoadingMore(false);
        setRefreshing(false);
        isFetchingRef.current = false;
      }
    },
    [] // stable; uses no component state directly
  );

  // Initial load
  useEffect(() => {
    fetchPage(undefined);
  }, [fetchPage]);

  // Pull-to-refresh: reset cursor → fresh first page
  const handleRefresh = useCallback(() => {
    setRefreshing(true);
    setNextBefore(null);
    setHasMore(true);
    fetchPage(undefined);
  }, [fetchPage]);

  // Infinite scroll: request the next cursor page
  const handleLoadMore = useCallback(() => {
    if (!hasMore || loadingMore || feedLoading || isSearchActive || !nextBefore) return;
    fetchPage(nextBefore);
  }, [hasMore, loadingMore, feedLoading, isSearchActive, nextBefore, fetchPage]);

  // ── Search ──────────────────────────────────────────────────────────────────
  const runSearch = useCallback(async (q: string) => {
    if (!q.trim()) {
      setIsSearchActive(false);
      setSearchResults([]);
      setSearchError(null);
      return;
    }
    setIsSearchActive(true);
    setSearchLoading(true);
    setSearchError(null);
    try {
      const data = await api.searchPosts(q.trim());
      setSearchResults(data.posts ?? []);
    } catch (e: any) {
      setSearchError(e?.message || "Search failed. Please try again.");
      setSearchResults([]);
    } finally {
      setSearchLoading(false);
    }
  }, []);

  const handleSearchChange = useCallback(
    (text: string) => {
      setSearchQuery(text);
      if (searchDebounceRef.current) clearTimeout(searchDebounceRef.current);
      searchDebounceRef.current = setTimeout(() => runSearch(text), 400);
    },
    [runSearch]
  );

  const handleSearchClear = useCallback(() => {
    setSearchQuery("");
    setIsSearchActive(false);
    setSearchResults([]);
    setSearchError(null);
    Keyboard.dismiss();
  }, []);

  // ── Interactions ─────────────────────────────────────────────────────────
  const handleLike = useCallback(
    async (postId: number) => {
      if (likedState[postId]) return;
      setLikedState((prev) => ({ ...prev, [postId]: true }));
      try {
        const res = await api.createInteraction(postId, "like");
        if (res.interests) updateUserInterests(res.interests);
      } catch {
        setLikedState((prev) => ({ ...prev, [postId]: false }));
      }
    },
    [likedState, updateUserInterests]
  );

  const logView = useCallback(
    async (postId: number) => {
      try {
        const res = await api.createInteraction(postId, "view");
        if (res.interests) updateUserInterests(res.interests);
      } catch {
        viewedPostIdsRef.current.delete(postId);
      }
    },
    [updateUserInterests]
  );

  const onViewableItemsChanged = useRef(
    ({ viewableItems }: { viewableItems: ViewToken[] }) => {
      viewableItems.forEach((vt) => {
        const post = vt.item as Post | undefined;
        if (!post || viewedPostIdsRef.current.has(post.id)) return;
        viewedPostIdsRef.current.add(post.id);
        logView(post.id);
      });
    }
  ).current;

  const viewabilityConfig = useRef({
    itemVisiblePercentThreshold: 60,
    minimumViewTime: 300,
  }).current;

  // ── Derived display ───────────────────────────────────────────────────────
  const displayData = isSearchActive ? searchResults : posts;
  const isListLoading = isSearchActive ? searchLoading : feedLoading;
  const listError = isSearchActive ? searchError : feedError;

  // ── Render ────────────────────────────────────────────────────────────────
  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.container}>

        {/* App Header */}
        <View style={styles.header}>
          <Text style={styles.headerTitle}>Guised Up</Text>
          <Text style={styles.headerSubtitle}>Your AI-personalized authentic feed</Text>
        </View>

        {/* Search Bar */}
        <View style={styles.searchBarWrapper}>
          <View style={styles.searchBar}>
            <Ionicons name="search-outline" size={18} color="#9CA3AF" style={styles.searchIcon} />
            <TextInput
              style={styles.searchInput}
              placeholder="Search posts by topic or keyword…"
              placeholderTextColor="#9CA3AF"
              value={searchQuery}
              onChangeText={handleSearchChange}
              returnKeyType="search"
              onSubmitEditing={() => runSearch(searchQuery)}
            />
            {searchQuery.length > 0 && (
              <TouchableOpacity
                onPress={handleSearchClear}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              >
                <Ionicons name="close-circle" size={18} color="#9CA3AF" />
              </TouchableOpacity>
            )}
          </View>
          {isSearchActive && !searchLoading && (
            <Text style={styles.searchResultCount}>
              {searchResults.length} result{searchResults.length !== 1 ? "s" : ""} for &ldquo;{searchQuery}&rdquo;
            </Text>
          )}
        </View>

        {/* Content */}
        {isListLoading && displayData.length === 0 ? (
          <View style={styles.centeredState}>
            <ActivityIndicator size="large" color="#4F46E5" />
          </View>
        ) : listError ? (
          <View style={styles.centeredState}>
            <Ionicons name="cloud-offline-outline" size={48} color="#EF4444" />
            <Text style={styles.errorText}>{listError}</Text>
            <TouchableOpacity
              style={styles.retryButton}
              onPress={() =>
                isSearchActive ? runSearch(searchQuery) : fetchPage(undefined)
              }
            >
              <Text style={styles.retryButtonText}>Try Again</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <FlatList
            data={displayData}
            keyExtractor={(item) => item.id.toString()}
            renderItem={({ item }) => (
              <FeedItem
                item={item}
                isLiked={!!likedState[item.id]}
                onLike={handleLike}
              />
            )}
            onViewableItemsChanged={onViewableItemsChanged}
            viewabilityConfig={viewabilityConfig}
            keyboardShouldPersistTaps="handled"
            refreshControl={
              !isSearchActive ? (
                <RefreshControl
                  refreshing={refreshing}
                  onRefresh={handleRefresh}
                  colors={["#4F46E5"]}
                  tintColor="#4F46E5"
                />
              ) : undefined
            }
            contentContainerStyle={styles.listContent}
            initialNumToRender={8}
            windowSize={7}
            removeClippedSubviews
            /* Cursor-based infinite scroll */
            onEndReached={!isSearchActive ? handleLoadMore : undefined}
            onEndReachedThreshold={0.4}
            ListFooterComponent={
              !isSearchActive && loadingMore ? (
                <View style={styles.footerLoader}>
                  <ActivityIndicator size="small" color="#4F46E5" />
                  <Text style={styles.footerLoaderText}>Loading more…</Text>
                </View>
              ) : !isSearchActive && !hasMore && posts.length > 0 ? (
                <Text style={styles.endOfFeedText}>You're all caught up ✓</Text>
              ) : null
            }
            ListEmptyComponent={
              <View style={styles.centeredState}>
                {isSearchActive ? (
                  <>
                    <Ionicons name="search-outline" size={48} color="#9CA3AF" />
                    <Text style={styles.emptyText}>No results found</Text>
                    <Text style={styles.emptySubtext}>
                      Try different keywords or a broader search term.
                    </Text>
                  </>
                ) : (
                  <>
                    <Ionicons name="chatbubbles-outline" size={48} color="#9CA3AF" />
                    <Text style={styles.emptyText}>No posts yet.</Text>
                    <Text style={styles.emptySubtext}>
                      Create the first post or pull down to refresh!
                    </Text>
                  </>
                )}
              </View>
            }
          />
        )}
      </View>
    </SafeAreaView>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: "#F3F4F6" },
  container: { flex: 1 },

  // Header
  header: {
    backgroundColor: "#fff",
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: "#E5E7EB",
  },
  headerTitle: { fontSize: 22, fontWeight: "bold", color: "#111827" },
  headerSubtitle: { fontSize: 11, color: "#6B7280", marginTop: 2 },

  // Search bar
  searchBarWrapper: {
    backgroundColor: "#fff",
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: "#E5E7EB",
  },
  searchBar: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#F3F4F6",
    borderRadius: 10,
    paddingHorizontal: 10,
    height: 40,
    borderWidth: 1,
    borderColor: "#E5E7EB",
  },
  searchIcon: { marginRight: 6 },
  searchInput: { flex: 1, fontSize: 14, color: "#111827" },
  searchResultCount: { fontSize: 12, color: "#6B7280", marginTop: 6 },

  // States
  centeredState: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    padding: 40,
    marginTop: 40,
  },
  errorText: {
    fontSize: 15,
    fontWeight: "600",
    color: "#EF4444",
    textAlign: "center",
    marginTop: 12,
  },
  retryButton: {
    marginTop: 16,
    backgroundColor: "#4F46E5",
    paddingHorizontal: 24,
    paddingVertical: 10,
    borderRadius: 8,
  },
  retryButtonText: { color: "#fff", fontWeight: "bold", fontSize: 14 },
  emptyText: { fontSize: 18, fontWeight: "bold", color: "#4B5563", marginTop: 12 },
  emptySubtext: {
    fontSize: 14,
    color: "#9CA3AF",
    textAlign: "center",
    marginTop: 6,
    lineHeight: 20,
  },

  // List
  listContent: { padding: 12, paddingBottom: 24 },
  footerLoader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 16,
  },
  footerLoaderText: { fontSize: 13, color: "#6B7280", marginLeft: 6 },
  endOfFeedText: { textAlign: "center", fontSize: 13, color: "#9CA3AF", paddingVertical: 20 },

  // Card
  card: {
    backgroundColor: "#fff",
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.03,
    shadowRadius: 4,
    elevation: 1,
  },
  cardHeader: { flexDirection: "row", alignItems: "center", marginBottom: 12 },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "#E0E7FF",
    justifyContent: "center",
    alignItems: "center",
    marginRight: 10,
  },
  avatarText: { color: "#4F46E5", fontWeight: "bold", fontSize: 16 },
  headerInfo: { flex: 1 },
  userName: { fontSize: 15, fontWeight: "bold", color: "#111827" },
  timeText: { fontSize: 12, color: "#9CA3AF" },
  scoreBadge: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#EEF2F6",
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  scoreBadgeLabel: { fontSize: 10, color: "#4B5563", fontWeight: "500", marginRight: 3 },
  scoreBadgeValue: { fontSize: 12, fontWeight: "bold", color: "#1F2937" },
  postText: { fontSize: 15, color: "#374151", lineHeight: 22, marginBottom: 12 },
  postImage: { width: "100%", height: 200, borderRadius: 8, marginBottom: 12 },
  divider: { height: 1, backgroundColor: "#F3F4F6", marginBottom: 12 },
  cardFooter: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  authScoreContainer: { flexDirection: "row", alignItems: "center" },
  authScoreText: { fontSize: 13, fontWeight: "600", marginLeft: 6 },
  likeButton: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 6,
  },
  likeText: { fontSize: 13, fontWeight: "600", color: "#6B7280", marginLeft: 6 },
  likedText: { color: "#EF4444" },
});