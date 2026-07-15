<?php

namespace App\Http\Controllers;

use App\Models\Post;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Carbon\Carbon;

class FeedController extends Controller
{
    public function index(Request $request)
    {
        $user = $request->user();

        $before = $request->query('before');
        $limit = min((int) $request->query('limit', 20), 50);

        $excludeIds = collect(
            explode(',', $request->query('exclude', ''))
        )
            ->filter()
            ->map(fn($id) => (int) $id)
            ->values();

        $timeWindow = now()->subDays(30);

        $semanticScores = collect();

        if (!empty($user->interests)) {

            $pinecone = Http::withHeaders([
                'Api-Key' => env('PINECONE_API_KEY'),
                'X-Pinecone-Api-Version' => '2025-10',
            ])->post(
                    env('PINECONE_HOST') . '/records/namespaces/posts/search',
                    [
                        'query' => [
                            'top_k' => 40,
                            'inputs' => [
                                'text' => $user->interests,
                            ],
                            'filter' => [
                                'created_at' => [
                                    '$gte' => $timeWindow->timestamp,
                                ],
                                'authenticity_score' => [
                                    '$gte' => 4,
                                ],
                            ],
                        ],
                    ]
                );

            if ($pinecone->successful()) {
                $semanticScores = collect(
                    $pinecone->json('result.hits', [])
                )->mapWithKeys(function ($hit) {
                    return [
                        (int) $hit['_id'] => (float) $hit['_score'],
                    ];
                });
            }
        }

        $relationshipScores = DB::table('interactions')
            ->join('posts', 'posts.id', '=', 'interactions.post_id')
            ->select(
                'posts.user_id',
                DB::raw('SUM(interactions.weight) as score')
            )
            ->where('interactions.user_id', $user->id)
            ->groupBy('posts.user_id')
            ->pluck('score', 'posts.user_id');

        $recentQuery = Post::with('user')
            ->where('created_at', '>=', $timeWindow)
            ->whereNotIn('id', $excludeIds);

        if ($before) {
            $recentQuery->where('created_at', '<', $before);
        }

        $recentPosts = $recentQuery
            ->latest()
            ->take(20)
            ->get();

        $semanticPosts = collect();

        if ($semanticScores->isNotEmpty()) {

            $semanticQuery = Post::with('user')
                ->whereIn('id', $semanticScores->keys())
                ->where('created_at', '>=', $timeWindow)
                ->whereNotIn('id', $excludeIds);

            if ($before) {
                $semanticQuery->where('created_at', '<', $before);
            }

            $semanticPosts = $semanticQuery->get();
        }

        $posts = $recentPosts
            ->concat($semanticPosts)
            ->unique('id')
            ->values();

        $posts = $posts->map(function ($post) use ($semanticScores, $relationshipScores) {

            $semantic = $semanticScores[$post->id] ?? 0;

            $relationship = min(
                ($relationshipScores[$post->user_id] ?? 0) / 20,
                1
            );

            $authenticity = $post->authenticity_score / 10;

            $hours = now()->diffInHours($post->created_at);

            $recency = exp(-$hours / 72);

            $score =
                ($semantic * 0.40) +
                ($relationship * 0.25) +
                ($authenticity * 0.20) +
                ($recency * 0.15);

            $post->feed_score = round($score, 4);

            return $post;
        });

        $posts = $posts
            ->sortByDesc('feed_score')
            ->take($limit)
            ->values();

        return response()->json([
            'posts' => $posts,
            'next_before' => $posts->isNotEmpty()
                ? Carbon::parse($posts->min('created_at'))->toISOString()
                : null,
            'has_more' => $posts->count() === $limit,
        ]);
    }
}