<?php

namespace App\Http\Controllers;

use App\Models\Post;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Http;

class PostController extends Controller
{
    public function store(Request $request)
    {
        $validated = $request->validate([
            'text' => ['required', 'string', 'max:2000'],
            'image_url' => ['nullable', 'url'],
        ]);

        $user = $request->user();

        $prompt = <<<PROMPT
You are an authenticity classifier.

Evaluate how authentic this social media post feels.

Higher scores:
- personal experiences
- genuine emotions
- casual writing
- natural language
- honest storytelling

Lower scores:
- promotional
- marketing
- engagement bait
- clickbait
- overly polished
- excessive hashtags

It must be a floating integar between 1-10

Return ONLY valid number.

5.8, 4.5 , 9.8
PROMPT;

        $aiResponse = Http::withToken(env('AI_API_KEY'))
            ->post(env('AI_URL') . '/chat/completions', [
                'model' => 'nvidia/nemotron-3-super-120b-a12b',
                'messages' => [
                    [
                        'role' => 'system',
                        'content' => $prompt,
                    ],
                    [
                        'role' => 'user',
                        'content' => $validated['text'],
                    ],
                ],
                'temperature' => 0,
            ]);


        $score = 5.0;

        if ($aiResponse->successful()) {
            $content = trim($aiResponse->json('choices.0.message.content'));

            if (is_numeric($content)) {
                $score = max(1, min(10, (float) $content));
            }
        }

        $post = Post::create([
            'user_id' => $user->id,
            'text' => $validated['text'],
            'image_url' => $validated['image_url'] ?? null,
            'authenticity_score' => $score,
        ]);


        Http::withHeaders([
            'Api-Key' => env('PINECONE_API_KEY'),
            'Content-Type' => 'application/x-ndjson',
            'X-Pinecone-Api-Version' => '2025-10',
        ])->withBody(
                json_encode([
                    '_id' => (string) $post->id,
                    'text' => $post->text,
                    'post_id' => (string) $post->id,
                    'user_id' => (string) $user->id,
                    'authenticity_score' => $score,
                    'created_at' => now()->timestamp,
                ]),
                'application/x-ndjson'
            )->post(
                env('PINECONE_HOST') . '/records/namespaces/posts/upsert'
            );


        return response()->json([
            'message' => 'Post created successfully',
            'post' => $post,
        ], 201);
    }
}