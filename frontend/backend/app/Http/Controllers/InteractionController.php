<?php

namespace App\Http\Controllers;

use App\Models\Interaction;
use App\Models\Post;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Http;

class InteractionController extends Controller
{
    public function store(Request $request)
    {
        $validated = $request->validate([
            'post_id' => ['required', 'exists:posts,id'],
            'type' => ['required', 'in:view,like'],
        ]);

        $user = $request->user();

        $existingInteraction = Interaction::where('user_id', $user->id)
            ->where('post_id', $validated['post_id'])
            ->where('type', $validated['type'])
            ->first();

        if ($existingInteraction) {
            return response()->json([
                'message' => 'Interaction already exists.'
            ], 409);
        }

        $weight = $validated['type'] === 'like' ? 3 : 1;

        $interaction = Interaction::create([
            'user_id' => $user->id,
            'post_id' => $validated['post_id'],
            'type' => $validated['type'],
            'weight' => $weight,
        ]);

        $post = Post::find($validated['post_id']);

        $prompt = <<<PROMPT
You maintain a user's long-term interest profile.

Current interests:
{$user->interests}

The user interacted with this post:

{$post->text}

Interaction type:
{$validated['type']}

Interaction strength:
{$weight}

Rules:
- Update the interest profile.
- Likes indicate much stronger interest than views.
- Reinforce existing interests.
- Add new interests only if they are clearly represented.
- Remove interests only if they are no longer relevant.
- Keep the profile under 150 words.
- Return ONLY the updated interest text.
PROMPT;

        $response = Http::withToken(env('AI_API_KEY'))
            ->post(env('AI_URL') . '/chat/completions', [
                'model' => 'nvidia/nemotron-3-super-120b-a12b',
                'messages' => [
                    [
                        'role' => 'system',
                        'content' => $prompt,
                    ]
                ],
                'temperature' => 0.2,
            ]);

        if ($response->successful()) {
            $interests = trim(
                $response->json('choices.0.message.content') ?? ''
            );

            if (!empty($interests)) {
                $user->interests = $interests;
                $user->save();
            }
        }

        return response()->json([
            'message' => 'Interaction created successfully.',
            'interaction' => $interaction,
            'interests' => $user->fresh()->interests,
        ], 201);
    }
}