<?php

namespace App\Http\Controllers;

use Illuminate\Http\Request;
use App\Models\Interaction;

class UserInteractionController extends Controller
{
    public function index(Request $request)
    {
        $interactions = Interaction::where(
            'user_id',
            $request->user()->id
        )
            ->get(['post_id', 'type']);

        return response()->json([
            'interactions' => $interactions
        ]);
    }
}