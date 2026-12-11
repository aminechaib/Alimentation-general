<?php

namespace App\Http\Controllers;

use App\Http\Requests\ReturnRequest;
use App\Models\Sale;
use App\Models\SaleReturn;
use App\Services\ReturnService;
use Inertia\Inertia;
use Inertia\Response;

class ReturnController extends Controller
{
    public function index(): Response
    {
        return Inertia::render('returns/index', [
            'returns' => SaleReturn::query()
                ->with(['sale:id,reference', 'user:id,name'])
                ->withCount('items')
                ->latest()
                ->paginate(15),
        ]);
    }

    public function store(ReturnRequest $request, ReturnService $service)
    {
        $sale = Sale::findOrFail($request->integer('sale_id'));
        $service->createForSale(
            $sale,
            $request->validated()['items'],
            $request->input('reason'),
            $request->input('refund_method', 'cash'),
            $request->user()->id,
        );

        return back()->with('success', 'Retour enregistré et stock mis à jour.');
    }
}
