<?php

namespace App\Http\Controllers;

use App\Http\Requests\CategoryRequest;
use App\Models\Category;
use App\Services\ActivityLogger;
use Illuminate\Http\RedirectResponse;
use Inertia\Inertia;
use Inertia\Response;

class CategoryController extends Controller
{
    public function index(): Response
    {
        return Inertia::render('categories/index', [
            'categories' => Category::query()
                ->withCount('products')
                ->with('parent:id,name')
                ->orderBy('name')
                ->get(),
            'parents' => Category::query()->orderBy('name')->get(['id', 'name']),
        ]);
    }

    public function store(CategoryRequest $request): RedirectResponse
    {
        $category = Category::create($request->validated());
        ActivityLogger::log('category.created', $category, 'Catégorie créée: '.$category->name);

        return back()->with('success', 'Catégorie créée.');
    }

    public function update(CategoryRequest $request, Category $category): RedirectResponse
    {
        $category->update($request->validated());
        ActivityLogger::log('category.updated', $category, 'Catégorie modifiée: '.$category->name);

        return back()->with('success', 'Catégorie mise à jour.');
    }

    public function destroy(Category $category): RedirectResponse
    {
        if ($category->products()->exists()) {
            return back()->with('error', 'Impossible de supprimer une catégorie contenant des produits.');
        }
        $category->delete();
        ActivityLogger::log('category.deleted', $category, 'Catégorie supprimée: '.$category->name);

        return back()->with('success', 'Catégorie supprimée.');
    }
}
