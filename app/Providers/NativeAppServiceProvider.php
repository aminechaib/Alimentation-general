<?php

namespace App\Providers;

use App\Models\Setting;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Config;
use Illuminate\Support\Facades\Schema;
use Native\Desktop\Contracts\ProvidesPhpIni;
use Native\Desktop\Facades\Window;

class NativeAppServiceProvider implements ProvidesPhpIni
{
    /**
     * Executed once the native application has been booted.
     * Use this method to open windows, register global shortcuts, etc.
     */
    public function boot(): void
    {
        $this->ensureAppKey();
        $this->prepareDatabase();

        Window::open()
            ->title(config('app.name', 'Alimentation Générale'))
            ->width(1366)
            ->height(860)
            ->minWidth(1100)
            ->minHeight(700)
            ->rememberState()
            ->showDevTools(false);
    }

    /**
     * Return an array of php.ini directives to be set.
     */
    public function phpIni(): array
    {
        return [];
    }

    private function prepareDatabase(): void
    {
        $path = config('database.connections.sqlite.database');
        if (! is_string($path) || $path === '' || str_starts_with($path, ':memory:')) {
            return;
        }

        if (! is_dir(dirname($path))) {
            mkdir(dirname($path), 0755, true);
        }
        if (! file_exists($path)) {
            touch($path);
        }

        Config::set('database.connections.sqlite.database', $path);

        Artisan::call('migrate', ['--force' => true]);

        if (Schema::hasTable('settings') && ! Setting::query()->exists()) {
            Artisan::call('db:seed', ['--force' => true]);
        }
    }

    private function ensureAppKey(): void
    {
        if (filled(config('app.key'))) {
            return;
        }

        $keyFile = storage_path('app/app.key');
        if (is_file($keyFile)) {
            $stored = trim((string) file_get_contents($keyFile));
            if ($stored !== '') {
                Config::set('app.key', $stored);
                return;
            }
        }

        $key = 'base64:'.base64_encode(random_bytes(32));
        Config::set('app.key', $key);

        if (! is_dir(dirname($keyFile))) {
            mkdir(dirname($keyFile), 0755, true);
        }
        @file_put_contents($keyFile, $key);
    }
}
