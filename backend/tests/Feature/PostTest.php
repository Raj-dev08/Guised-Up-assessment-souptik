<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class PostTest extends TestCase
{
    use RefreshDatabase;

    public function test_authenticated_user_can_create_post()
    {
        $user = User::factory()->create();

        Sanctum::actingAs($user);

        $response = $this->postJson('/api/posts', [
            'text' => 'Hello World',
            'image_url' => null,
        ]);

        $response->assertStatus(201);

        $this->assertDatabaseHas('posts', [
            'text' => 'Hello World',
            'user_id' => $user->id,
        ]);
    }
}