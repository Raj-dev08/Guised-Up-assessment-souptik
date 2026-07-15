<?php

namespace App\Http\Controllers;

use App\Models\Post;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Http;

class SearchController extends Controller
{
    public function search(Request $request)
    {
        $validated = $request->validate([
            'query' => ['required', 'string', 'max:255'],
        ]);

        $query = $validated['query'];

        // Exact matches
        $exactPosts = Post::with('user')
            ->where(function ($q) use ($query) {
                $q->where('text', 'ILIKE', "%{$query}%")
                    ->orWhereHas('user', function ($user) use ($query) {
                        $user->where('name', 'ILIKE', "%{$query}%");
                    });
            })
            ->orderByDesc('authenticity_score')
            ->get();

        $exactIds = $exactPosts->pluck('id')->toArray();
        $exactLookup = array_flip($exactIds);

        // Semantic search
        $pinecone = Http::withHeaders([
            'Api-Key' => env('PINECONE_API_KEY'),
            'X-Pinecone-Api-Version' => '2025-10',
        ])->post(
                env('PINECONE_HOST') . '/records/namespaces/posts/search',
                [
                    'query' => [
                        'top_k' => 20,
                        'inputs' => [
                            'text' => $query,
                        ],
                    ],
                ]
            );

        $semanticPosts = collect();

        if ($pinecone->successful()) {

            $hits = collect($pinecone->json('result.hits', []));

            // Fetch all posts in ONE query
            $postIds = $hits
                ->pluck('_id')
                ->map(fn($id) => (int) $id)
                ->toArray();

            $posts = Post::with('user')
                ->whereIn('id', $postIds)
                ->get()
                ->keyBy('id');

            $semanticPosts = $hits
                ->map(function ($hit) use ($posts) {

                    $post = $posts->get((int) $hit['_id']);

                    if (!$post) {
                        return null;
                    }

                    $semanticScore = (float) ($hit['_score'] ?? $hit['score'] ?? 0);
                    $auth = $post->authenticity_score / 10;

                    $post->final_score =
                        ($semanticScore * 0.7) +
                        ($auth * 0.3);

                    return $post;
                })
                ->filter()
                ->reject(fn($post) => isset($exactLookup[$post->id]))
                ->sortByDesc('final_score')
                ->values();
        }

        $posts = $exactPosts
            ->concat($semanticPosts)
            ->values();

        return response()->json([
            'posts' => $posts,
        ]);
    }
}