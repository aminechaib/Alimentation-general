<?php

namespace App\Support;

use Illuminate\Support\Carbon;

class Reference
{
    /**
     * Generate a sequential, human readable document reference.
     * Format: PREFIX-YYYYMMDD-00001
     */
    public static function next(string $prefix, string $modelClass, ?Carbon $date = null): string
    {
        $date = $date ?: now();
        $base = $prefix.'-'.$date->format('Ymd').'-';
        $sequence = $modelClass::query()->where('reference', 'like', $base.'%')->count() + 1;

        do {
            $reference = $base.str_pad((string) $sequence, 5, '0', STR_PAD_LEFT);
            $sequence++;
        } while ($modelClass::query()->where('reference', $reference)->exists());

        return $reference;
    }
}
