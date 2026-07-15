<?php

namespace Tests\Feature;

use App\Models\Post;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class FeedTest extends TestCase
{
    use RefreshDatabase;

    public function test_user_can_fetch_feed()
    {
        $user = User::factory()->create();

        Sanctum::actingAs($user);

        Post::factory()->count(3)->create();

        $response = $this->getJson('/api/feed');

        $response
            ->assertStatus(200)
            ->assertJsonStructure([
                'posts'
            ]);
    }
}