<?php

namespace App\Http\Controllers;

use App\Models\Setting;
use App\Services\ActivityLogger;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

class SettingController extends Controller
{
    private const ALLOWED = [
        'shop_name', 'shop_address', 'shop_phone', 'shop_email', 'currency', 'vat_rate',
        'receipt_footer', 'receipt_width', 'allow_negative_stock', 'allow_discount', 'low_stock_threshold',
    ];

    public function index(): Response
    {
        $defaults = [
            'shop_name' => config('app.name'),
            'shop_address' => '',
            'shop_phone' => '',
            'shop_email' => '',
            'currency' => 'DZD',
            'vat_rate' => '0',
            'receipt_footer' => 'Merci de votre visite',
            'receipt_width' => '80',
            'allow_negative_stock' => '0',
            'allow_discount' => '0',
            'low_stock_threshold' => '0',
        ];

        return Inertia::render('settings/index', [
            'settings' => array_merge($defaults, Setting::allAsArray()),
        ]);
    }

    public function update(Request $request): RedirectResponse
    {
        $data = $request->validate([
            'settings' => ['required', 'array'],
        ]);

        foreach ($data['settings'] as $key => $value) {
            if (in_array($key, self::ALLOWED, true)) {
                Setting::set($key, is_bool($value) ? ($value ? '1' : '0') : (string) $value);
            }
        }

        ActivityLogger::log('settings.updated', null, 'Paramètres mis à jour');

        return back()->with('success', 'Paramètres enregistrés.');
    }
}
