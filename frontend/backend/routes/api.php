<?php


use Illuminate\Support\Facades\Route;
use App\Http\Controllers\AuthController;
use App\Http\Controllers\PostController;
use App\Http\Controllers\FeedController;
use App\Http\Controllers\SearchController;
use App\Http\Controllers\InteractionController;
use App\Http\Controllers\UserInteractionController;

// Public auth routes
Route::post('/register', [AuthController::class, 'register']);
Route::post('/login', [AuthController::class, 'login']);


// Protected routes
Route::middleware('auth:sanctum')->group(function () {

    Route::post('/logout', [AuthController::class, 'logout']);


    // Posts
    Route::post('/posts', [PostController::class, 'store']);


    // Personalized feed
    Route::get('/feed', [FeedController::class, 'index']);

    Route::get(
        '/user/interactions',
        [UserInteractionController::class, 'index']
    );


    // Semantic search
    Route::get('/search', [SearchController::class, 'search']);


    // User interactions
    Route::post('/interactions', [InteractionController::class, 'store']);

});